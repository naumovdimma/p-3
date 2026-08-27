<?php

namespace backend\models;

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
        return [
            'id',
            'message_id',
            'uploaded_by',
            'name',
            'size',
            'mime',
            'path',
            'url' => function (self $m) {
                // path is stored as "/uploads/chat/...", resolvable from web root
                return $m->path;
            },
            'created_at',
        ];
    }
}
