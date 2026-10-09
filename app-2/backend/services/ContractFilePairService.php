<?php

namespace backend\services;

use backend\models\ContractFilePair;
use backend\models\File;
use backend\models\MonthlyProject;
use backend\models\Project;
use Yii;
use yii\db\Transaction;
use yii\web\UploadedFile;

/** Stores contract PDF/DOCX files as one visible, retry-safe operation. */
final class ContractFilePairService
{
    private const MAX_FILE_SIZE = 26214400; // 25 MiB per file.

    /**
     * @return array{request_id:string,files:array{0:File,1:File}}
     */
    public static function save(
        string $requestId,
        string $entityType,
        int $entityId,
        ?int $projectId,
        string $requestFingerprint,
        UploadedFile $pdfUpload,
        UploadedFile $docxUpload,
        ?int $employeeId,
    ): array {
        [$category, $resolvedProjectId] = self::resolveTarget($entityType, $entityId, $projectId);
        self::validateUpload($pdfUpload, 'pdf');
        self::validateUpload($docxUpload, 'docx');
        $payloadHash = hash('sha256', json_encode([
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'request_fingerprint' => $requestFingerprint,
        ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));

        $existing = ContractFilePair::findOne(['request_id' => $requestId]);
        if ($existing) {
            return self::existingResult($existing, $payloadHash);
        }

        $staged = [];
        $transaction = null;
        try {
            $staged[] = self::stageFile($pdfUpload, 'application/pdf', $entityType, $entityId, $resolvedProjectId, $category, $employeeId);
            $staged[] = self::stageFile($docxUpload, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', $entityType, $entityId, $resolvedProjectId, $category, $employeeId);

            $transaction = Yii::$app->db->beginTransaction();
            foreach ($staged as $item) {
                /** @var File $file */
                $file = $item['file'];
                if (!$file->save(false)) {
                    throw new \RuntimeException('Could not save contract file metadata');
                }
            }

            $pair = new ContractFilePair([
                'request_id' => $requestId,
                'payload_hash' => $payloadHash,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'pdf_file_id' => $staged[0]['file']->id,
                'docx_file_id' => $staged[1]['file']->id,
            ]);
            if (!$pair->save(false)) {
                throw new \RuntimeException('Could not save contract pair metadata');
            }
            $transaction->commit();
            self::setResponseStatus(201);

            return self::result($pair);
        } catch (\Throwable $error) {
            if ($transaction instanceof Transaction && $transaction->isActive) {
                try {
                    $transaction->rollBack();
                } catch (\Throwable $rollbackError) {
                    Yii::error('Contract-pair database rollback failed: ' . $rollbackError->getMessage(), __METHOD__);
                }
            }

            // A failed commit can have an unknown outcome. Check the durable
            // idempotency record before removing objects referenced by rows.
            try {
                $committed = ContractFilePair::findOne(['request_id' => $requestId]);
            } catch (\Throwable $lookupError) {
                Yii::error('Could not resolve contract-pair save outcome: ' . $lookupError->getMessage(), __METHOD__);
                throw new \RuntimeException('Save outcome is not yet known; retry the same request id', 0, $error);
            }

            if ($committed) {
                if (!hash_equals((string) $committed->payload_hash, $payloadHash)) {
                    self::cleanup($staged);
                    throw new \yii\web\ConflictHttpException('This request id is already used for a different contract');
                }
                if (!self::isSameStagedPair($committed, $staged)) {
                    self::cleanup($staged);
                }
                self::setResponseStatus(200);
                return self::result($committed);
            }

            self::cleanup($staged);
            throw $error;
        }
    }

    /** @return array{0:string,1:?int} */
    private static function resolveTarget(string $entityType, int $entityId, ?int $projectId): array
    {
        if ($entityType === 'project') {
            if ($projectId !== null && $projectId !== $entityId) {
                throw new \yii\web\BadRequestHttpException('Project id does not match the target');
            }
            if (!Project::find()->where(['id' => $entityId])->exists()) {
                throw new \yii\web\NotFoundHttpException('Project not found');
            }
            return ['contract_draft', $entityId];
        }

        if ($entityType === 'monthly_project') {
            if ($projectId !== null) {
                throw new \yii\web\BadRequestHttpException('Monthly contracts must target a monthly project');
            }
            if (!MonthlyProject::find()->where(['id' => $entityId])->exists()) {
                throw new \yii\web\NotFoundHttpException('Monthly project not found');
            }
            return ['contract', null];
        }

        throw new \yii\web\BadRequestHttpException('Unsupported contract target');
    }

    private static function validateUpload(UploadedFile $upload, string $extension): void
    {
        if ($upload->error !== UPLOAD_ERR_OK || !is_file($upload->tempName) || !is_readable($upload->tempName)) {
            throw new \yii\web\BadRequestHttpException('A contract file was not uploaded completely');
        }
        if ($upload->size <= 0 || $upload->size > self::MAX_FILE_SIZE) {
            throw new \yii\web\BadRequestHttpException('Contract files must be between 1 byte and 25 MiB');
        }
        if (strtolower(pathinfo($upload->name, PATHINFO_EXTENSION)) !== $extension) {
            throw new \yii\web\BadRequestHttpException('Contract file extension does not match its format');
        }

        $handle = fopen($upload->tempName, 'rb');
        $signature = $handle ? fread($handle, $extension === 'pdf' ? 5 : 4) : false;
        if ($handle) {
            fclose($handle);
        }
        $valid = $extension === 'pdf'
            ? $signature === '%PDF-'
            : $signature === "PK\x03\x04";
        if (!$valid) {
            throw new \yii\web\BadRequestHttpException('Uploaded contract file content is invalid');
        }
        if ($extension === 'docx') {
            $archive = new \ZipArchive();
            if ($archive->open($upload->tempName, \ZipArchive::CHECKCONS) !== true) {
                throw new \yii\web\BadRequestHttpException('The Word contract is not a valid DOCX archive');
            }
            $hasDocument = $archive->locateName('word/document.xml') !== false;
            $archive->close();
            if (!$hasDocument) {
                throw new \yii\web\BadRequestHttpException('The Word contract is missing its document body');
            }
        }
    }

    /** @return array{file:File,object_id:?string,local_path:?string} */
    private static function stageFile(
        UploadedFile $upload,
        string $mimeType,
        string $entityType,
        int $entityId,
        ?int $projectId,
        string $category,
        ?int $employeeId,
    ): array {
        $objectId = null;
        $localPath = null;
        if (ProjectStorageService::isConfigured()) {
            $objectId = ProjectStorageService::uploadFile($upload->tempName, $upload->name, $mimeType);
            $path = ProjectStorageService::pathForObject($objectId);
        } else {
            $directory = Yii::getAlias('@app/web/uploads');
            if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
                throw new \RuntimeException('Failed to create upload directory');
            }
            $localName = bin2hex(random_bytes(16)) . '_' . basename($upload->name);
            $localPath = $directory . '/' . $localName;
            if (!$upload->saveAs($localPath)) {
                if (is_file($localPath)) {
                    @unlink($localPath);
                }
                throw new \RuntimeException('Failed to stage contract file');
            }
            $path = '/uploads/' . $localName;
        }

        $file = new File([
            'project_id' => $projectId,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'category' => $category,
            'original_name' => substr($upload->name, 0, 500),
            'path' => $path,
            'mime_type' => $mimeType,
            'size' => $upload->size,
            'uploaded_by_employee_id' => $employeeId,
        ]);

        return ['file' => $file, 'object_id' => $objectId, 'local_path' => $localPath];
    }

    /** @param array<int,array{file:File,object_id:?string,local_path:?string}> $staged */
    private static function cleanup(array $staged): void
    {
        foreach ($staged as $item) {
            if ($item['object_id']) {
                try {
                    ProjectStorageService::deleteObject($item['object_id']);
                } catch (\Throwable $error) {
                    Yii::error('Could not clean up a staged contract object: ' . $error->getMessage(), __METHOD__);
                }
            }
            if ($item['local_path'] && is_file($item['local_path']) && !@unlink($item['local_path'])) {
                Yii::error('Could not clean up a staged local contract file', __METHOD__);
            }
        }
    }

    /** @param array<int,array{file:File,object_id:?string,local_path:?string}> $staged */
    private static function isSameStagedPair(ContractFilePair $pair, array $staged): bool
    {
        return count($staged) === 2
            && (string) $pair->pdf_file_id === (string) $staged[0]['file']->id
            && (string) $pair->docx_file_id === (string) $staged[1]['file']->id;
    }

    private static function setResponseStatus(int $statusCode): void
    {
        if (Yii::$app instanceof \yii\web\Application) {
            Yii::$app->response->statusCode = $statusCode;
        }
    }

    /** @return array{request_id:string,files:array{0:File,1:File}} */
    private static function existingResult(ContractFilePair $pair, string $payloadHash): array
    {
        if (!hash_equals((string) $pair->payload_hash, $payloadHash)) {
            throw new \yii\web\ConflictHttpException('This request id is already used for a different contract');
        }
        return self::result($pair);
    }

    /** @return array{request_id:string,files:array{0:File,1:File}} */
    private static function result(ContractFilePair $pair): array
    {
        $files = File::find()->where(['id' => [$pair->pdf_file_id, $pair->docx_file_id]])
            ->orderBy(['id' => SORT_ASC])->all();
        if (count($files) !== 2) {
            throw new \yii\web\NotFoundHttpException('Saved contract pair is incomplete; retry with a new request id');
        }
        $ordered = [];
        foreach ([$pair->pdf_file_id, $pair->docx_file_id] as $id) {
            foreach ($files as $file) {
                if ((string) $file->id === (string) $id) {
                    $ordered[] = $file;
                    break;
                }
            }
        }
        if (count($ordered) !== 2) {
            throw new \yii\web\NotFoundHttpException('Saved contract pair is incomplete; retry with a new request id');
        }
        return ['request_id' => (string) $pair->request_id, 'files' => $ordered];
    }
}
