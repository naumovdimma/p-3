<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;

/**
 * @property int $id
 * @property string $kind
 * @property string|null $title
 * @property string|null $subtitle
 * @property int|null $project_id
 * @property int|null $created_by
 * @property string|null $last_message_at
 * @property string $created_at
 * @property string $updated_at
 */
class ChatConversation extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%chat_conversation}}';
    }

    public function rules(): array
    {
        return [
            [['kind'], 'required'],
            ['kind', 'in', 'range' => ['direct', 'group']],
            [['title', 'subtitle'], 'string', 'max' => 255],
            [['project_id', 'created_by'], 'integer'],
            [['last_message_at'], 'safe'],
        ];
    }

    public function fields(): array
    {
        return [
            'id',
            'kind',
            'title',
            'subtitle',
            'project_id',
            'created_by',
            'last_message_at',
            'created_at',
            'updated_at',
        ];
    }

    public function extraFields(): array
    {
        return ['participants', 'lastMessage'];
    }

    public function getParticipants(): ActiveQuery
    {
        return $this->hasMany(ChatParticipant::class, ['conversation_id' => 'id']);
    }

    public function getMessages(): ActiveQuery
    {
        return $this->hasMany(ChatMessage::class, ['conversation_id' => 'id']);
    }

    public function getLastMessage(): ActiveQuery
    {
        return $this->hasOne(ChatMessage::class, ['conversation_id' => 'id'])
            ->orderBy(['created_at' => SORT_DESC, 'id' => SORT_DESC]);
    }
}
