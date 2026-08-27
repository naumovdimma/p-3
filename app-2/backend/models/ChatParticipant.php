<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;

/**
 * @property int $id
 * @property int $conversation_id
 * @property int $user_id
 * @property string $role
 * @property int|null $last_read_message_id
 * @property bool $muted
 * @property string $joined_at
 */
class ChatParticipant extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%chat_participant}}';
    }

    public function rules(): array
    {
        return [
            [['conversation_id', 'user_id'], 'required'],
            [['conversation_id', 'user_id', 'last_read_message_id'], 'integer'],
            ['role', 'in', 'range' => ['owner', 'member']],
            ['role', 'default', 'value' => 'member'],
            ['muted', 'boolean'],
        ];
    }

    public function fields(): array
    {
        return [
            'id',
            'conversation_id',
            'user_id',
            'role',
            'last_read_message_id',
            'muted',
            'joined_at',
        ];
    }

    public function getConversation(): ActiveQuery
    {
        return $this->hasOne(ChatConversation::class, ['id' => 'conversation_id']);
    }

    public function getUser(): ActiveQuery
    {
        return $this->hasOne(User::class, ['id' => 'user_id']);
    }
}
