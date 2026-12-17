<?php

namespace backend\controllers;

use backend\models\ChatAttachment;
use backend\services\ProjectStorageService;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\ServerErrorHttpException;
use yii\web\ServiceUnavailableHttpException;
use yii\web\UploadedFile;

class ChatAttachmentController extends BaseApiController
{
    public $modelClass = ChatAttachment::class;

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['index'], $actions['create'], $actions['update'], $actions['delete']);
        return $actions;
    }

    /**
     * POST /api/chat/attachments
     * multipart/form-data: file
     * Returns: { id, name, size, mime, url }
     */
    public function actionCreate(): array
    {
        $user = AuthController::authenticateByToken();

        $file = UploadedFile::getInstanceByName('file');
        if (!$file) {
            throw new BadRequestHttpException('No file uploaded');
        }

        if (!ProjectStorageService::isConfigured()) {
            throw new ServiceUnavailableHttpException('Project file storage is not configured');
        }

        try {
            $objectId = ProjectStorageService::uploadFile($file->tempName, $file->name, $file->type);
        } catch (\Throwable) {
            Yii::error('Failed to save chat attachment to project storage', __METHOD__);
            throw new ServerErrorHttpException('Failed to save uploaded file');
        }

        $att = new ChatAttachment();
        $att->uploaded_by = (int) $user->id;
        $att->name = $file->name;
        $att->size = (int) $file->size;
        $att->mime = $file->type ?: null;
        $att->path = ProjectStorageService::pathForObject($objectId);

        if (!$att->save()) {
            try {
                ProjectStorageService::deleteObject($objectId);
            } catch (\Throwable) {
                Yii::warning('Failed to clean up an unreferenced chat attachment object', __METHOD__);
            }
            throw new BadRequestHttpException('Failed to save attachment: ' . implode(', ', $att->getFirstErrors()));
        }

        Yii::$app->response->statusCode = 201;
        return $att->toArray([], ['url']);
    }
}
