<?php

namespace backend\services;

use backend\models\Employee;
use backend\models\File;
use backend\models\MaintenanceVisit;
use backend\models\MonthlyAddress;
use backend\models\MonthlyProject;
use backend\models\ObjectPassport;
use Yii;
use yii\db\Expression;
use yii\db\Query;
use yii\web\BadRequestHttpException;
use yii\web\ConflictHttpException;
use yii\web\NotFoundHttpException;
use yii\web\HttpException;
use yii\web\UploadedFile;

/** Server-side data boundary for the external maintenance questionnaire. */
final class MaintenanceIntegrationService
{
    /** These CRM roles may be identified as engineers by the questionnaire. */
    public const ENGINEER_ROLES = [
        'engineer',
        'service_engineer',
        'commissioning_engineer',
        'installation_team',
        'tech_director',
    ];

    private const MAX_FILES = 20;
    private const MAX_FILE_BYTES = 52428800; // 50 MiB per file
    private const MAX_TOTAL_FILE_BYTES = 209715200; // 200 MiB per submission

    /** @return array{items: array<int, array<string, mixed>>} */
    public static function employees(): array
    {
        $rows = Employee::find()
            ->where(['primary_role' => self::ENGINEER_ROLES])
            ->orderBy(['name' => SORT_ASC, 'id' => SORT_ASC])
            ->all();

        $items = [];
        foreach ($rows as $employee) {
            $items[] = [
                'employee_id' => (int) $employee->id,
                'name' => (string) $employee->name,
                'phone' => self::normalizePhone($employee->phone),
                'role' => (string) $employee->primary_role,
            ];
        }

        return ['items' => $items];
    }

    /** @return array<string, mixed> */
    public static function searchObjects(string $query, int $limit, int $offset, ?int $responsibleEmployeeId): array
    {
        $query = trim($query);
        if ($query !== '') {
            preg_match_all('/./us', $query, $characters);
            if (count($characters[0] ?? []) < 2) {
                throw new BadRequestHttpException('Укажите не менее двух символов для поиска объекта');
            }
        } elseif ($responsibleEmployeeId === null) {
            throw new BadRequestHttpException(
                'Укажите q для поиска или responsible_employee_id для списка объектов сотрудника'
            );
        }
        if ($limit < 1 || $limit > 100 || $offset < 0) {
            throw new BadRequestHttpException('Параметры limit/offset вне допустимого диапазона');
        }

        $objects = ObjectPassport::find()->with('responsibleEngineer');
        if ($query !== '') {
            $objects->andWhere(['or',
                ['ilike', 'client_name', $query],
                ['ilike', 'address', $query],
                ['ilike', 'object_code', $query],
            ]);
        }

        if ($responsibleEmployeeId !== null) {
            $objects->andWhere(['responsible_engineer_id' => $responsibleEmployeeId]);
        }

        $total = (int) (clone $objects)->count();
        $rows = $objects
            ->orderBy(['client_name' => SORT_ASC, 'address' => SORT_ASC, 'id' => SORT_ASC])
            ->offset($offset)
            ->limit($limit)
            ->all();

        $items = self::summaries($rows);
        $nextOffset = $offset + count($items);

        return [
            'items' => $items,
            'total' => $total,
            'next_offset' => $nextOffset < $total ? $nextOffset : null,
        ];
    }

    /** @return array<string, mixed>|null */
    public static function getObject(int $objectId): ?array
    {
        $object = ObjectPassport::find()->with('responsibleEngineer')->where(['id' => $objectId])->one();
        if (!$object) {
            return null;
        }
        return self::summaries([$object])[0] ?? null;
    }

    /**
     * Apply an idempotent partial update to a single visit.
     * Uploaded bytes are stored through Amazi Storage before their metadata is
     * committed; failed transactions clean up any successfully uploaded blobs.
     *
     * @param array<string, mixed> $payload
     * @param UploadedFile[] $uploadedFiles
     * @return array<string, mixed>
     */
    public static function syncObject(int $objectId, array $payload, array $uploadedFiles): array
    {
        [$normalized, $files, $requestHash] = self::validateSubmission($payload, $uploadedFiles);
        $requestHash = hash('sha256', $objectId . ':' . $requestHash);
        $db = Yii::$app->db;
        $transaction = $db->beginTransaction();
        $uploadedObjectIds = [];

        try {
            // Serialize retries with the same idempotency key, including the
            // first request where no receipt row exists yet.
            $db->createCommand(
                'SELECT pg_advisory_xact_lock(731994, hashtext(:submission_id))',
                [':submission_id' => $normalized['submission_id']]
            )->queryScalar();

            $receipt = (new Query())
                ->from('{{%maintenance_integration_receipt}}')
                ->where(['submission_id' => $normalized['submission_id']])
                ->one($db);
            if ($receipt) {
                if (!hash_equals((string) $receipt['request_hash'], $requestHash)) {
                    throw new ConflictHttpException('submission_id уже использован для другого содержимого');
                }
                $response = json_decode((string) $receipt['response_json'], true);
                $transaction->commit();
                return is_array($response) ? $response : ['ok' => true, 'submission_id' => $normalized['submission_id']];
            }

            $lockedObjectId = $db->createCommand(
                'SELECT id FROM {{%object_passport}} WHERE id = :object_id FOR UPDATE',
                [':object_id' => $objectId]
            )->queryScalar();
            $object = $lockedObjectId === false
                ? null
                : ObjectPassport::findOne((int) $lockedObjectId);
            if (!$object) {
                throw new NotFoundHttpException('Объект CRM не найден');
            }

            $employee = Employee::find()
                ->where(['id' => $normalized['employee_id']])
                ->andWhere(['primary_role' => self::ENGINEER_ROLES])
                ->one();
            if (!$employee) {
                throw new BadRequestHttpException('employee_id не найден среди инженеров CRM');
            }

            // The object lock serializes independent submissions for the same visit.
            // submission_id identifies a retry, visit_uid identifies a visit across edits.
            $query = MaintenanceVisit::find()->where([
                'object_id' => $objectId, 'visit_uid' => $normalized['visit_uid'],
            ]);
            if ($normalized['visit_uid'] === null) {
                // Older clients send partial patches without a visit UID. Never merge
                // different dates, installers, contracts or a pre-migration cumulative form.
                $query->andWhere([
                    'visit_date' => $normalized['visit_date'],
                    'engineer_employee_id' => (int) $employee->id,
                    'legacy_merged' => false,
                ])->andWhere(['not', ['source_updated_at' => null]]);
                if ($normalized['monthly_project_id']) {
                    $query->andWhere(['monthly_project_id' => $normalized['monthly_project_id']]);
                }
            }
            $visit = $query->orderBy(['id' => SORT_DESC])->one();
            // An omitted status also means submitted. Without an explicit UID a
            // fresh submission must not overwrite an already completed visit.
            if ($visit && $normalized['visit_uid'] === null
                && in_array($visit->status, ['submitted', 'verified'], true)) {
                $visit = null;
            }
            if (!$visit) {
                $visit = new MaintenanceVisit();
                $visit->object_id = $objectId;
                $visit->visit_uid = $normalized['visit_uid'];
                $visit->status = 'submitted';
            } elseif ($visit->source_updated_at !== null) {
                $previousSourceTime = new \DateTimeImmutable((string) $visit->source_updated_at, new \DateTimeZone('UTC'));
                if ($normalized['changed_at'] < $previousSourceTime) {
                    throw new ConflictHttpException('Получено устаревшее обновление; текущие данные ТО не изменены');
                }
            }

            if ($visit->visit_date && $normalized['visit_date'] && $visit->visit_date !== $normalized['visit_date']) {
                throw new ConflictHttpException('Для другого выезда передайте новый visit_uid');
            }
            if ($normalized['monthly_project_id']) {
                if ($visit->monthly_project_id && (int) $visit->monthly_project_id !== $normalized['monthly_project_id']) {
                    throw new ConflictHttpException('Выезд уже связан с другим договором');
                }
                $visit->monthly_project_id = $normalized['monthly_project_id'];
            }
            $currentValues = is_array($visit->data) ? $visit->data : [];
            $visit->data = array_replace($currentValues, $normalized['fields']);
            $visit->last_changed_fields = array_keys($normalized['fields']);
            $visit->last_changed_files = [];
            $visit->engineer_employee_id = (int) $employee->id;
            $visit->last_saved_by_employee_id = (int) $employee->id;
            $now = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
            $visit->last_saved_at = $now->format('Y-m-d H:i:s.uP');
            // The Yii/PostgreSQL migration type is timestamp without time zone;
            // persist an explicit UTC wall time and restore UTC on reads.
            $visit->source_updated_at = $normalized['changed_at']->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d H:i:s.u');
            $visit->status = $normalized['status'] ?? 'submitted';
            if (isset($normalized['visit_date'])) {
                $visit->visit_date = $normalized['visit_date'];
            }

            if (!$visit->save()) {
                throw new BadRequestHttpException($visit->getFirstError('monthly_project_id') ?: 'Не удалось сохранить анкету ТО');
            }

            $changedFiles = [];
            foreach ($files as $fileInfo) {
                if (!ProjectStorageService::isConfigured()) {
                    throw new HttpException(503, 'Хранилище файлов CRM не настроено');
                }

                $objectIdInStorage = ProjectStorageService::uploadFile(
                    $fileInfo['upload']->tempName,
                    $fileInfo['original_name'],
                    $fileInfo['mime_type']
                );
                $uploadedObjectIds[] = $objectIdInStorage;

                $file = new File();
                $file->entity_type = 'maintenance_visit';
                $file->entity_id = (int) $visit->id;
                $file->category = $fileInfo['field_id'];
                $file->original_name = $fileInfo['original_name'];
                $file->path = ProjectStorageService::pathForObject($objectIdInStorage);
                $file->mime_type = $fileInfo['mime_type'];
                $file->size = (int) $fileInfo['upload']->size;
                $file->uploaded_by_employee_id = (int) $employee->id;

                if (!$file->save()) {
                    throw new \RuntimeException('Unable to save maintenance file metadata');
                }

                $changedFiles[] = [
                    'file_id' => (int) $file->id,
                    'field_id' => $fileInfo['field_id'],
                    'original_name' => $fileInfo['original_name'],
                    'mime_type' => $fileInfo['mime_type'],
                    'size' => (int) $fileInfo['upload']->size,
                ];
            }

            $visit->last_changed_files = $changedFiles;
            $visit->last_saved_at = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s.uP');
            if (!$visit->save(false, ['last_changed_files', 'last_saved_at', 'updated_at'])) {
                throw new \RuntimeException('Unable to save maintenance change markers');
            }

            $response = [
                'ok' => true,
                'submission_id' => $normalized['submission_id'],
                'crm_object_id' => $objectId,
                'maintenance_id' => (int) $visit->id,
                'visit_uid' => $visit->visit_uid,
                'monthly_project_id' => $visit->monthly_project_id ? (int) $visit->monthly_project_id : null,
                'crm_updated_at' => self::formatDateTime($visit->last_saved_at),
                'source_changed_at' => self::formatDateTime($normalized['changed_at']),
                'changed_fields' => array_keys($normalized['fields']),
                'changed_files' => $changedFiles,
            ];

            $db->createCommand()->insert('{{%maintenance_integration_receipt}}', [
                'submission_id' => $normalized['submission_id'],
                'request_hash' => $requestHash,
                'object_id' => $objectId,
                'response_json' => json_encode($response, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
            ])->execute();

            $transaction->commit();
            return $response;
        } catch (\Throwable $error) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }
            foreach ($uploadedObjectIds as $storageObjectId) {
                try {
                    ProjectStorageService::deleteObject($storageObjectId);
                } catch (\Throwable $cleanupError) {
                    Yii::warning('Failed to clean up an integration upload after rollback', __METHOD__);
                }
            }
            if ($error instanceof \yii\web\HttpException) {
                throw $error;
            }
            Yii::error('Maintenance integration update failed: ' . get_class($error), __METHOD__);
            throw new \yii\web\ServerErrorHttpException('Не удалось сохранить обновление ТО');
        }
    }

    /** @return array{0: array<string, mixed>, 1: array<int, array<string, mixed>>, 2: string} */
    private static function validateSubmission(array $payload, array $uploadedFiles): array
    {
        $allowedKeys = ['submission_id', 'visit_uid', 'monthly_project_id', 'employee_id', 'changed_at', 'fields', 'files', 'visit_date', 'status'];
        $unknownKeys = array_diff(array_keys($payload), $allowedKeys);
        if ($unknownKeys) {
            throw new BadRequestHttpException('В payload присутствуют неизвестные поля');
        }

        $submissionId = $payload['submission_id'] ?? null;
        if (!is_string($submissionId) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/D', $submissionId)) {
            throw new BadRequestHttpException('submission_id обязателен и должен быть стабильным идентификатором отправки');
        }

        $visitUid = $payload['visit_uid'] ?? null;
        if ($visitUid !== null && (!is_string($visitUid) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/D', $visitUid))) {
            throw new BadRequestHttpException('Некорректный visit_uid');
        }
        $projectId = $payload['monthly_project_id'] ?? null;
        if ($projectId !== null && (!is_int($projectId) || $projectId <= 0)) {
            throw new BadRequestHttpException('Некорректный monthly_project_id');
        }
        $employeeId = filter_var($payload['employee_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$employeeId || $employeeId < 1) {
            throw new BadRequestHttpException('Укажите корректный employee_id');
        }

        $changedAtRaw = $payload['changed_at'] ?? null;
        if (!is_string($changedAtRaw) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/D', $changedAtRaw)) {
            throw new BadRequestHttpException('changed_at должен быть датой ISO 8601 с часовым поясом');
        }
        try {
            $changedAt = new \DateTimeImmutable($changedAtRaw);
        } catch (\Throwable $error) {
            throw new BadRequestHttpException('changed_at содержит некорректную дату');
        }

        $fields = $payload['fields'] ?? [];
        if (!is_array($fields) || ($fields !== [] && array_is_list($fields))) {
            throw new BadRequestHttpException('fields должен быть объектом с ID полей и значениями');
        }
        foreach ($fields as $fieldId => $_value) {
            if (!is_string($fieldId) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/D', $fieldId)) {
                throw new BadRequestHttpException('Некорректный ID поля ТО');
            }
        }

        $fileMetadata = $payload['files'] ?? [];
        if (!is_array($fileMetadata) || !array_is_list($fileMetadata) || count($fileMetadata) > self::MAX_FILES) {
            throw new BadRequestHttpException('files должен быть списком не более чем из 20 файлов');
        }
        if (count($fileMetadata) !== count($uploadedFiles)) {
            throw new BadRequestHttpException('Количество записей в files должно совпадать с количеством файлов files[]');
        }
        if (!$fields && !$uploadedFiles) {
            throw new BadRequestHttpException('Передайте хотя бы одно изменённое поле или файл');
        }

        $preparedFiles = [];
        $totalBytes = 0;
        $fileDigests = [];
        foreach ($uploadedFiles as $index => $upload) {
            $metadata = $fileMetadata[$index] ?? null;
            if (!$metadata || !is_array($metadata)) {
                throw new BadRequestHttpException('У каждого файла должен быть указан field_id');
            }
            $fieldId = $metadata['field_id'] ?? null;
            if (!is_string($fieldId) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/D', $fieldId)) {
                throw new BadRequestHttpException('У каждого файла должен быть корректный field_id');
            }
            if ($upload->error !== UPLOAD_ERR_OK || !$upload->tempName || !is_file($upload->tempName)) {
                throw new BadRequestHttpException('Не удалось получить загруженный файл');
            }
            if ($upload->size < 1 || $upload->size > self::MAX_FILE_BYTES) {
                throw new BadRequestHttpException('Размер одного файла не должен превышать 50 МиБ');
            }
            $totalBytes += (int) $upload->size;
            if ($totalBytes > self::MAX_TOTAL_FILE_BYTES) {
                throw new BadRequestHttpException('Общий размер файлов не должен превышать 200 МиБ');
            }

            $originalName = self::safeOriginalName((string) $upload->name);
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $mimeType = $finfo->file($upload->tempName) ?: 'application/octet-stream';
            $blockedMimeTypes = [
                'text/html', 'application/xhtml+xml', 'image/svg+xml', 'text/javascript',
                'application/javascript', 'application/x-httpd-php', 'text/x-php',
                'application/x-msdownload', 'application/x-executable', 'application/x-sh',
            ];
            $extension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
            $blockedExtensions = ['html', 'htm', 'xhtml', 'svg', 'js', 'mjs', 'php', 'phtml', 'phar', 'exe', 'dll', 'sh', 'bat', 'cmd'];
            if (in_array(strtolower($mimeType), $blockedMimeTypes, true) || in_array($extension, $blockedExtensions, true)) {
                throw new BadRequestHttpException('Этот тип файла нельзя прикрепить к ТО');
            }

            $digest = hash_file('sha256', $upload->tempName);
            if (!is_string($digest)) {
                throw new BadRequestHttpException('Не удалось проверить содержимое файла');
            }
            $preparedFiles[] = [
                'upload' => $upload,
                'field_id' => $fieldId,
                'original_name' => $originalName,
                'mime_type' => $mimeType,
                'sha256' => $digest,
            ];
            $fileDigests[] = ['field_id' => $fieldId, 'name' => $originalName, 'sha256' => $digest];
        }

        $visitDate = null;
        if (array_key_exists('visit_date', $payload) && $payload['visit_date'] !== null && $payload['visit_date'] !== '') {
            $visitDate = is_string($payload['visit_date']) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $payload['visit_date']) : false;
            $errors = \DateTimeImmutable::getLastErrors();
            if (!$visitDate || ($errors !== false && ($errors['warning_count'] || $errors['error_count'])) || $visitDate->format('Y-m-d') !== $payload['visit_date']) {
                throw new BadRequestHttpException('visit_date должен иметь формат YYYY-MM-DD');
            }
            $visitDate = $visitDate->format('Y-m-d');
        }

        $status = $payload['status'] ?? null;
        if ($status !== null && !in_array($status, ['in_progress', 'submitted'], true)) {
            throw new BadRequestHttpException('Для интеграции допустимы статусы in_progress или submitted');
        }

        $normalized = [
            'submission_id' => $submissionId,
            'visit_uid' => $visitUid,
            'monthly_project_id' => $projectId,
            'employee_id' => (int) $employeeId,
            'changed_at' => $changedAt,
            'fields' => $fields,
            'visit_date' => $visitDate,
            'status' => $status,
        ];
        $canonicalPayload = self::canonicalize($payload);
        $requestHash = hash('sha256', json_encode([
            'payload' => $canonicalPayload,
            'files' => $fileDigests,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));

        return [$normalized, $preparedFiles, $requestHash];
    }

    /** @param ObjectPassport[] $objects @return array<int, array<string, mixed>> */
    private static function summaries(array $objects): array
    {
        if (!$objects) {
            return [];
        }

        $objectIds = array_map(static fn(ObjectPassport $object): int => (int) $object->id, $objects);
        // A late edit to an older visit must not replace the current questionnaire.
        $latest = MaintenanceVisit::find()
            ->select(new Expression('DISTINCT ON (object_id) id'))
            ->where(['object_id' => $objectIds])
            ->orderBy(new Expression('object_id, visit_date DESC NULLS LAST, id DESC'));
        $visits = MaintenanceVisit::find()
            ->with('files')
            ->where(['id' => $latest])
            ->indexBy('object_id')
            ->all();
        $projectsByObject = self::maintenanceProjectsByObject($objectIds);

        $items = [];
        foreach ($objects as $object) {
            $responsible = $object->responsibleEngineer;
            $visit = $visits[(string) $object->id] ?? $visits[(int) $object->id] ?? null;
            $contract = self::maintenanceContract($projectsByObject[$object->id] ?? []);
            $start = $contract?->contract_start_date;
            $end = $contract?->contract_end_date;
            $files = [];
            if ($visit) {
                foreach ($visit->files as $file) {
                    $files[] = self::fileSummary($file);
                }
            }

            $items[] = [
                'crm_object_id' => (int) $object->id,
                'customer_name' => $object->client_name,
                'address' => $object->address,
                'responsible' => $responsible ? [
                    'employee_id' => (int) $responsible->id,
                    'name' => (string) $responsible->name,
                ] : null,
                'contact' => self::contactSummaries($object->contacts_on_site ?? []),
                'systems' => $contract ? self::maintenanceSystems($contract, (int) $object->id) : [],
                'maintenance_contract' => $start || $end ? [
                    'start_date' => $start,
                    'end_date' => $end,
                ] : null,
                'maintenance' => [
                    'maintenance_id' => $visit ? (int) $visit->id : null,
                    'visit_uid' => $visit?->visit_uid,
                    'monthly_project_id' => $visit?->monthly_project_id ? (int) $visit->monthly_project_id : null,
                    'status' => $visit?->status,
                    'visit_date' => $visit?->visit_date,
                    'values' => $visit && is_array($visit->data) ? $visit->data : new \stdClass(),
                    'changed_fields' => $visit && is_array($visit->last_changed_fields) ? $visit->last_changed_fields : [],
                    'changed_files' => $visit && is_array($visit->last_changed_files) ? $visit->last_changed_files : [],
                    'crm_updated_at' => $visit?->last_saved_at,
                    'source_changed_at' => $visit?->source_updated_at
                        ? self::formatDateTime(new \DateTimeImmutable((string) $visit->source_updated_at, new \DateTimeZone('UTC')))
                        : null,
                    'files' => $files,
                ],
            ];
        }
        return $items;
    }

    /**
     * @param int[] $objectIds
     * @return array<int, MonthlyProject[]>
     */
    private static function maintenanceProjectsByObject(array $objectIds): array
    {
        $addressObjectsByProject = [];
        $links = MonthlyAddress::find()
            ->select(['monthly_project_id', 'object_id'])
            ->where(['object_id' => $objectIds])
            ->asArray()
            ->all();
        foreach ($links as $link) {
            $objectId = (int) $link['object_id'];
            $addressObjectsByProject[(int) $link['monthly_project_id']][$objectId] = $objectId;
        }

        $projects = MonthlyProject::find()
            ->select([
                'id', 'object_id', 'lifecycle_state', 'contract_start_date', 'contract_end_date',
                'services', 'sites', 'questionnaire_data',
            ])
            ->where(['or', ['object_id' => $objectIds], ['id' => array_keys($addressObjectsByProject)]])
            ->orderBy(new Expression('COALESCE(contract_start_date, contract_end_date) DESC NULLS LAST, id DESC'))
            ->all();
        $requested = array_fill_keys($objectIds, true);
        $projectsByObject = [];
        foreach ($projects as $project) {
            $coveredObjects = $addressObjectsByProject[(int) $project->id] ?? [];
            $primaryId = (int) $project->object_id;
            if (isset($requested[$primaryId])) {
                $coveredObjects[$primaryId] = $primaryId;
            }
            foreach ($coveredObjects as $objectId) {
                $projectsByObject[$objectId][] = $project;
            }
        }
        return $projectsByObject;
    }

    /** @param MonthlyProject[] $projects Newest dated contract first. */
    private static function maintenanceContract(array $projects): ?MonthlyProject
    {
        $today = date('Y-m-d');
        $latestDated = null;
        foreach ($projects as $project) {
            $start = $project->contract_start_date;
            $end = $project->contract_end_date;
            if (!$start && !$end) {
                continue;
            }
            $latestDated ??= $project;
            if ($project->lifecycle_state === 'active' && $start && $start <= $today && (!$end || $end >= $today)) {
                return $project;
            }
        }
        return $latestDated ?? ($projects[0] ?? null);
    }

    /** @return string[] */
    private static function maintenanceSystems(MonthlyProject $contract, int $objectId): array
    {
        $labels = [
            'apu' => 'АПУ',
            'rspi' => 'РСПИ',
            'fire' => 'АПС',
            'soue' => 'СОУЭ',
            'alarm' => 'ОС',
            'video' => 'Видеонаблюдение',
            'access' => 'СКУД',
        ];
        $sites = is_array($contract->sites) ? $contract->sites : [];
        $questionnaire = is_array($contract->questionnaire_data) ? $contract->questionnaire_data : [];
        $siteQuestionnaires = is_array($questionnaire['sites_data'] ?? null) ? $questionnaire['sites_data'] : [];
        $detailsBySite = [];
        foreach ($siteQuestionnaires as $details) {
            if (is_array($details) && is_string($details['site_id'] ?? null)) {
                $detailsBySite[$details['site_id']] = $details;
            }
        }

        $siteSystems = [];
        $hasSiteDetails = false;
        foreach ($sites as $site) {
            if (!is_array($site) || (int) ($site['object_id'] ?? 0) !== $objectId) {
                continue;
            }
            $systems = is_array($site['systems'] ?? null) ? $site['systems'] : [];
            $details = $detailsBySite[(string) ($site['id'] ?? '')] ?? [];
            $hasSiteDetails = $hasSiteDetails || $systems !== []
                || array_key_exists('to_apu', $details) || array_key_exists('to_rspi', $details);
            foreach ($systems as $system) {
                if (is_string($system)) {
                    $siteSystems[$system] = true;
                }
            }
            foreach (['apu' => 'to_apu', 'rspi' => 'to_rspi'] as $system => $blockName) {
                $block = $details[$blockName] ?? null;
                if (is_array($block) && (!empty($block['equipment']) || !empty($block['works']))) {
                    $siteSystems[$system] = true;
                }
            }
        }

        $services = $hasSiteDetails ? $siteSystems : (is_array($contract->services) ? $contract->services : []);
        return array_values(array_filter($labels, static fn(string $key): bool => !empty($services[$key]), ARRAY_FILTER_USE_KEY));
    }

    /** @param mixed $contacts @return array<int, array<string, mixed>> */
    private static function contactSummaries($contacts): array
    {
        if (!is_array($contacts)) {
            return [];
        }

        $publicFields = array_fill_keys(['id', 'name', 'role', 'phone', 'email'], true);
        $summaries = [];
        foreach ($contacts as $contact) {
            if (is_array($contact)) {
                $summaries[] = array_intersect_key($contact, $publicFields);
            }
        }

        return $summaries;
    }

    /** @return array<string, mixed> */
    private static function fileSummary(File $file): array
    {
        // Storage links are short-lived. Mint one per object GET so the
        // questionnaire can load already-uploaded files when the object is
        // reopened, without exposing the project-storage credential.
        $downloadUrl = ProjectStorageService::resolveDownloadPath($file->path);

        return [
            'file_id' => (int) $file->id,
            'field_id' => $file->category,
            'original_name' => $file->original_name,
            'mime_type' => $file->mime_type,
            'size' => (int) $file->size,
            'uploaded_at' => $file->created_at,
            'download_url' => $downloadUrl !== '' ? $downloadUrl : null,
        ];
    }

    private static function normalizePhone(?string $phone): ?string
    {
        if ($phone === null || trim($phone) === '') {
            return null;
        }
        $phone = trim($phone);
        $digits = preg_replace('/\D+/', '', $phone);
        if (str_starts_with($phone, '+') && strlen($digits) >= 8 && strlen($digits) <= 15) {
            return '+' . $digits;
        }
        if (strlen($digits) === 10) {
            return '+7' . $digits;
        }
        if (strlen($digits) === 11 && ($digits[0] === '7' || $digits[0] === '8')) {
            return '+7' . substr($digits, 1);
        }
        return $phone;
    }

    private static function safeOriginalName(string $name): string
    {
        $name = basename(str_replace('\\', '/', $name));
        $name = preg_replace('/[\x00-\x1F\x7F]/u', '', $name) ?? '';
        $name = trim($name);
        if ($name === '') {
            return 'attachment';
        }
        if (function_exists('mb_substr')) {
            return mb_substr($name, 0, 500, 'UTF-8');
        }
        if (function_exists('iconv_substr')) {
            $shortName = iconv_substr($name, 0, 500, 'UTF-8');
            if (is_string($shortName)) {
                return $shortName;
            }
        }
        return substr($name, 0, 500);
    }

    private static function canonicalize($value)
    {
        if (!is_array($value)) {
            return $value;
        }
        if (!array_is_list($value)) {
            ksort($value);
        }
        foreach ($value as $key => $item) {
            $value[$key] = self::canonicalize($item);
        }
        return $value;
    }

    private static function formatDateTime($value): ?string
    {
        if ($value instanceof \DateTimeInterface) {
            return $value->format(DATE_ATOM);
        }
        if (is_string($value) && $value !== '') {
            return (new \DateTimeImmutable($value))->format(DATE_ATOM);
        }
        return null;
    }
}
