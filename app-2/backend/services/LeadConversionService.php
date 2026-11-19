<?php

namespace backend\services;

use backend\models\Lead;
use backend\models\Project;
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
 */
final class LeadConversionService
{
    /** @return array{lead: Lead, project: Project} */
    public static function convert(Lead $lead, ?int $projectId = null): array
    {
        $transaction = Yii::$app->db->beginTransaction();

        try {
            $project = self::resolveProject($lead, $projectId);
            if ($project === null) {
                $project = self::createProjectFromLead($lead);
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

    private static function createProjectFromLead(Lead $lead): Project
    {
        $clientName = trim((string) $lead->name) ?: ('Лид #' . $lead->id);
        $address = trim((string) $lead->address);
        $objectId = $lead->object_id ? (int) $lead->object_id : null;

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
        $project->column = 'incoming';
        $project->priority = 'medium';
        $project->lead_id = (int) $lead->id;

        if ($address !== '') {
            $project->sites = [[
                'id' => 'lead-' . $lead->id,
                'object_id' => $objectId ? (string) $objectId : '',
                'address' => $address,
                'systems' => [],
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
}
