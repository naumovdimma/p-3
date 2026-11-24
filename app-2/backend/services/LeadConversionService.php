<?php

namespace backend\services;

use backend\models\Lead;
use backend\models\Project;
use backend\models\ProjectTimeline;
use backend\models\Questionnaire;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\ConflictHttpException;
use yii\web\NotFoundHttpException;

/**
 * Converts a lead into a project and keeps both records linked.
 *
 * A lead owns at most one linked project. Conversion can create a new project
 * from the lead's client data or attach an already created project; in both
 * cases the lead receives status "converted" and project_id.
 *
 * A new project is not an empty card: work directions become site systems,
 * the lead stage selects the project board column and the questionnaire is
 * prefilled so a КП can be assembled in the project without re-entering data.
 */
final class LeadConversionService
{
    /** Направление работ лида → инженерная система площадки проекта. */
    private const DIRECTION_SYSTEMS = [
        'sps' => 'fire',
        'soue' => 'soue',
        'rspi' => 'rspi',
        'channels' => 'channels',
        'oso_rso' => 'apu',
    ];

    /** Подписи систем для истории проекта. */
    private const SYSTEM_LABELS = [
        'fire' => 'АПС',
        'soue' => 'СОУЭ',
        'rspi' => 'РСПИ',
        'channels' => 'Каналы связи',
        'apu' => 'АПУ',
    ];

    /** Статус лида → этап (колонка) нового проекта. */
    private const STATUS_COLUMNS = [
        'new' => 'incoming',
        'called' => 'incoming',
        'survey_scheduled' => 'sales_quiz',
        'survey_done' => 'sales_quiz',
        'cp_issued' => 'cp_approval',
        'converted' => 'incoming',
        'rejected' => 'incoming',
    ];

    /** Направления, которые являются услугой, а не инженерной системой. */
    private const SERVICE_DIRECTIONS = ['maintenance', 'other'];

    /**
     * @return array{
     *     lead: Lead,
     *     project: Project,
     *     conversion: array{created: bool, column: ?string, systems: string[], questionnaire_prefilled: bool, service_directions: string[], object: array{id: ?int, address: string, created: bool, matched: bool}}
     * }
     */
    public static function convert(Lead $lead, ?int $projectId = null, ?int $objectId = null): array
    {
        $transaction = Yii::$app->db->beginTransaction();

        try {
            $project = self::resolveProject($lead, $projectId);
            // Паспорт объекта обязателен для обслуживания проекта, поэтому
            // объект подбирается или создаётся до сохранения карточки.
            // Уже привязанный к проекту объект не подменяем.
            $linkedObjectId = $project && $project->object_id ? (int) $project->object_id : null;
            $object = ObjectPassportLinkService::forLead($lead, $objectId ?? $linkedObjectId);
            $conversion = [
                'created' => false,
                'column' => $project?->column,
                'systems' => [],
                'questionnaire_prefilled' => false,
                'service_directions' => [],
                'object' => $object,
            ];

            if ($project === null) {
                $plan = self::conversionPlan($lead);
                $project = self::createProjectFromLead($lead, $plan, $object['id']);
                self::saveQuestionnaire($project, $lead, $plan);
                self::recordCreation($project, $lead, $plan, $object);

                $conversion = [
                    'created' => true,
                    'column' => $project->column,
                    'systems' => $plan['systems'],
                    'questionnaire_prefilled' => true,
                    'service_directions' => $plan['service_directions'],
                    'object' => $object,
                ];
            } elseif ($object['id'] !== null) {
                // Проект уже есть, но мог быть создан без объекта.
                ObjectPassportLinkService::attachToProject($project, $object['id']);
                $project->save(false);
            }

            self::link($lead, $project);
            $transaction->commit();
        } catch (\Throwable $e) {
            $transaction->rollBack();
            throw $e;
        }

        return [
            'lead' => $lead,
            'project' => $project,
            'conversion' => $conversion,
        ];
    }

    private static function resolveProject(Lead $lead, ?int $projectId): ?Project
    {
        if ($projectId !== null) {
            $project = Project::findOne($projectId);
            if (!$project) {
                throw new NotFoundHttpException('Проект не найден');
            }

            self::assertProjectCanBeLinked($project, $lead);
            return $project;
        }

        // Conversion is idempotent: a lead that is already linked reuses its
        // project instead of creating a duplicate on a repeated request.
        if ($lead->project_id) {
            $project = Project::findOne((int) $lead->project_id);
            if ($project) {
                self::assertProjectCanBeLinked($project, $lead);
                return $project;
            }
        }

        return null;
    }

    private static function assertProjectCanBeLinked(Project $project, Lead $lead): void
    {
        if ($project->lead_id && (int) $project->lead_id !== (int) $lead->id) {
            throw new ConflictHttpException('Этот проект уже связан с другим лидом');
        }
    }

    private static function createProjectFromLead(Lead $lead, array $plan, ?int $objectId): Project
    {
        $clientName = self::clientName($lead);
        $address = trim((string) $lead->address);

        $project = new Project();
        $project->title = $clientName;
        $project->client_name = $clientName;
        $project->client_phone = $lead->phone ?: null;
        $project->client_email = $lead->email ?: null;
        $project->client_inn = $lead->inn ?: null;
        $project->client_bik = $lead->bik ?: null;
        $project->client_account = $lead->account ?: null;
        $project->client_comment = $lead->comment ?: null;
        $project->lead_channel = $lead->channel ?: 'phone';
        $project->address = $address !== '' ? $address : null;
        $project->object_id = $objectId;
        $project->column = $plan['column'];
        $project->priority = 'medium';
        $project->lead_id = (int) $lead->id;

        // Площадка создаётся и без адреса, если у лида выбраны направления:
        // иначе системы некуда записать и проект снова окажется «пустым».
        if ($address !== '' || $plan['systems'] !== []) {
            $project->sites = [[
                'id' => $plan['site_id'],
                'object_id' => $objectId ? (string) $objectId : '',
                'address' => $address,
                'systems' => $plan['systems'],
            ]];
        }

        for ($attempt = 0; $attempt < 3; $attempt++) {
            $project->request_number = self::nextRequestNumber();
            if ($project->save()) {
                return $project;
            }
            if (!isset($project->errors['request_number'])) {
                break;
            }
        }

        throw new BadRequestHttpException(
            'Не удалось создать проект: ' . implode('; ', $project->getFirstErrors())
        );
    }

    /**
     * Что именно переносится из лида в новый проект. Один расчёт используется
     * и для записи, и для ответа API, чтобы интерфейс показывал фактический
     * результат, а не отдельную копию правил.
     *
     * @return array{directions: string[], systems: string[], service_directions: string[], column: string, needs_survey: bool, site_id: string}
     */
    private static function conversionPlan(Lead $lead): array
    {
        $directions = self::workDirections($lead);
        $systems = [];
        foreach ($directions as $direction) {
            $system = self::DIRECTION_SYSTEMS[$direction] ?? null;
            if ($system !== null && !in_array($system, $systems, true)) {
                $systems[] = $system;
            }
        }

        return [
            'directions' => $directions,
            'systems' => $systems,
            'service_directions' => array_values(array_filter(
                $directions,
                static fn(string $direction): bool => in_array($direction, self::SERVICE_DIRECTIONS, true)
            )),
            'column' => self::STATUS_COLUMNS[(string) $lead->status] ?? 'incoming',
            'needs_survey' => (bool) $lead->needs_survey,
            'site_id' => self::siteId($lead),
        ];
    }

    private static function saveQuestionnaire(Project $project, Lead $lead, array $plan): void
    {
        $address = trim((string) $lead->address);
        $needsSurvey = $plan['needs_survey'];
        $objectName = '';
        // sites_data должна ссылаться только на существующую площадку проекта;
        // без адреса и систем карточка остаётся без площадки.
        $hasSite = $address !== '' || $plan['systems'] !== [];

        $questionnaire = new Questionnaire();
        $questionnaire->project_id = (int) $project->id;
        $questionnaire->data = [
            'full_name' => self::clientName($lead),
            'inn' => trim((string) ($lead->inn ?? '')),
            'contact_email' => trim((string) ($lead->email ?? '')),
            'contact_phone' => trim((string) ($lead->phone ?? '')),
            'contact_messengers' => '',
            'contacts' => [],
            'object_name' => $objectName,
            'object_address' => $address,
            'object_status' => 'active',
            'bti_plan_uploaded' => false,
            'sites_data' => $hasSite ? [[
                'site_id' => $plan['site_id'],
                'object_name' => $objectName,
                'object_status' => 'active',
                'bti_plan_uploaded' => false,
            ]] : [],
            'needs_survey' => $needsSurvey,
            'survey_stage' => $needsSurvey ? 'before_cp' : null,
            'has_tu_tt' => false,
            'has_project_rso_ospi' => false,
            'has_fire_safety_project' => false,
            'has_voice_alert_system' => false,
            'has_fire_alarm_sps' => false,
            'has_rspi_one_channel' => false,
            'rspi_state' => null,
            // Тип работ (монтаж, проектирование, ТО) в лиде не выбирается:
            // менеджер уточняет его в проекте, а не получает выдуманное значение.
            'project_types' => [],
            'lead_source_info' => '',
            'manager_assigned' => '',
            'client_reward' => '',
        ];

        if (!$questionnaire->save()) {
            throw new \RuntimeException(
                'Не удалось заполнить анкету проекта: ' . implode('; ', $questionnaire->getFirstErrors())
            );
        }
    }

    /**
     * Проект должен объяснять, откуда он взялся и что уже перенесено, —
     * иначе менеджер снова видит «пустую» карточку без контекста.
     */
    private static function recordCreation(Project $project, Lead $lead, array $plan, array $object = []): void
    {
        $parts = ['Проект создан из лида ' . self::leadNumber($lead)];

        if (!empty($object['address'])) {
            $parts[] = !empty($object['created'])
                ? 'создан объект по адресу: ' . $object['address']
                : 'объект привязан: ' . $object['address'];
        }

        $labels = array_values(array_filter(array_map(
            static fn(string $system): ?string => self::SYSTEM_LABELS[$system] ?? null,
            $plan['systems']
        )));
        if ($labels !== []) {
            $parts[] = 'перенесены системы: ' . implode(', ', $labels);
        }
        $parts[] = 'анкета предзаполнена';

        $timeline = new ProjectTimeline();
        $timeline->project_id = (int) $project->id;
        $timeline->action = implode(' · ', $parts);
        $timeline->to_column = $project->column;
        $timeline->user_name = self::actorName();

        if (!$timeline->save()) {
            throw new \RuntimeException('Не удалось записать историю проекта');
        }
    }

    private static function link(Lead $lead, Project $project): void
    {
        self::assertProjectCanBeLinked($project, $lead);

        // A lead owns one project. If it is being moved to another project,
        // clear the old back-reference instead of leaving a stale link.
        $previousProjectId = $lead->project_id ? (int) $lead->project_id : null;
        if ($previousProjectId && $previousProjectId !== (int) $project->id) {
            Project::updateAll(
                ['lead_id' => null],
                ['id' => $previousProjectId, 'lead_id' => (int) $lead->id]
            );
        }

        $project->lead_id = (int) $lead->id;
        if (!$project->save(false)) {
            throw new \RuntimeException('Не удалось связать проект с лидом');
        }

        if (!$lead->object_id && $project->object_id) {
            $lead->object_id = (int) $project->object_id;
        }
        $lead->project_id = (int) $project->id;
        $lead->status = 'converted';
        if (!$lead->save(false)) {
            throw new \RuntimeException('Не удалось обновить лид');
        }
    }

    private static function nextRequestNumber(): string
    {
        do {
            $number = 'ЗВ-' . str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
        } while (Project::find()->where(['request_number' => $number])->exists());

        return $number;
    }

    /** @return string[] */
    private static function workDirections(Lead $lead): array
    {
        $value = $lead->work_directions;
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            $value = is_array($decoded) ? $decoded : [];
        }
        if (!is_array($value)) {
            $value = [];
        }

        $directions = array_values(array_filter(
            $value,
            static fn($direction): bool => is_string($direction) && $direction !== ''
        ));

        // Старые записи хранят только первое направление.
        if ($directions === [] && is_string($lead->work_direction) && $lead->work_direction !== '') {
            $directions = [$lead->work_direction];
        }

        return array_values(array_unique($directions));
    }

    private static function clientName(Lead $lead): string
    {
        return trim((string) $lead->name) ?: ('Лид #' . $lead->id);
    }

    private static function siteId(Lead $lead): string
    {
        return 'lead-' . $lead->id;
    }

    private static function leadNumber(Lead $lead): string
    {
        return 'LD-' . str_pad((string) $lead->id, 4, '0', STR_PAD_LEFT);
    }

    private static function actorName(): string
    {
        try {
            return (string) AuthorizationService::currentUser()->username;
        } catch (\Throwable $e) {
            return 'Система';
        }
    }
}
