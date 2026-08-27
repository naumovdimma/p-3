<?php

namespace backend\controllers;

use backend\models\ChatAttachment;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\ServerErrorHttpException;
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

        $sub = date('Y/m');
        $uploadDir = Yii::getAlias('@app/web/uploads/chat/' . $sub);
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
            throw new ServerErrorHttpException('Failed to create upload dir');
        }

        $safeName = uniqid('', true) . '_' . preg_replace('/[^A-Za-z0-9_.\-]/u', '_', $file->name);
        $absPath = $uploadDir . '/' . $safeName;
        if (!$file->saveAs($absPath)) {
            throw new ServerErrorHttpException('Failed to save uploaded file');
        }

        $att = new ChatAttachment();
        $att->uploaded_by = (int) $user->id;
        $att->name = $file->name;
        $att->size = (int) $file->size;
        $att->mime = $file->type ?: null;
        $att->path = '/uploads/chat/' . $sub . '/' . $safeName;

        if (!$att->save()) {
            @unlink($absPath);
            throw new BadRequestHttpException('Failed to save attachment: ' . implode(', ', $att->getFirstErrors()));
        }

        Yii::$app->response->statusCode = 201;
        return $att->toArray([], ['url']);
    }
}
