<?php

namespace backend\models;

use backend\services\ProjectStorageService;
use yii\db\ActiveRecord;

/**
 * @property int $id
 * @property int|null $message_id
 * @property int $uploaded_by
 * @property string $name
 * @property int $size
 * @property string|null $mime
 * @property string $path
 * @property string $created_at
 */
class ChatAttachment extends ActiveRecord
{
    private ?string $serializedDownloadPath = null;

    public static function tableName(): string
    {
        return '{{%chat_attachment}}';
    }

    public function rules(): array
    {
        return [
            [['name', 'path'], 'required'],
            [['message_id', 'uploaded_by', 'size'], 'integer'],
            [['name', 'path'], 'string', 'max' => 1000],
            ['mime', 'string', 'max' => 150],
        ];
    }

    public function fields(): array
    {
        $downloadPath = static fn (self $model): string => $model->downloadPathForResponse();

        return [
            'id',
            'message_id',
            'uploaded_by',
            'name',
            'size',
            'mime',
            'path' => $downloadPath,
            'url' => $downloadPath,
            'created_at',
        ];
    }

    private function downloadPathForResponse(): string
    {
        return $this->serializedDownloadPath ??= ProjectStorageService::resolveDownloadPath($this->path);
    }
}
