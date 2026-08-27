<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;

/**
 * @property int $id
 * @property int $conversation_id
 * @property int $author_id
 * @property string|null $text
 * @property string $created_at
 * @property string|null $edited_at
 * @property string|null $deleted_at
 */
class ChatMessage extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%chat_message}}';
    }

    public function rules(): array
    {
        return [
            [['conversation_id', 'author_id'], 'required'],
            [['conversation_id', 'author_id'], 'integer'],
            ['text', 'string'],
            [['edited_at', 'deleted_at'], 'safe'],
        ];
    }

    public function fields(): array
    {
        return [
            'id',
            'conversation_id',
            'author_id',
            'text',
            'created_at',
            'edited_at',
            'deleted_at',
            'attachments' => function (self $m) {
                return $m->attachments;
            },
        ];
    }

    public function getAttachments(): ActiveQuery
    {
        return $this->hasMany(ChatAttachment::class, ['message_id' => 'id']);
    }

    public function getConversation(): ActiveQuery
    {
        return $this->hasOne(ChatConversation::class, ['id' => 'conversation_id']);
    }
}
