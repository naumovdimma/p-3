<?php

namespace backend\models;

use yii\db\ActiveRecord;

class LeadActivity extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%lead_activity}}';
    }

    public function rules(): array
    {
        return [
            [['lead_id', 'activity_type', 'scheduled_at', 'comment'], 'required'],
            ['lead_id', 'integer'],
            ['activity_type', 'in', 'range' => ['call', 'meeting', 'email', 'video_call', 'other']],
            ['scheduled_at', 'validateScheduledAt'],
            ['comment', 'string'],
            ['result', 'string'],
            ['status', 'in', 'range' => ['planned', 'completed', 'cancelled']],
            ['created_by_user_id', 'integer'],
        ];
    }

    public function validateScheduledAt(string $attribute): void
    {
        if (!is_string($this->$attribute) || strtotime($this->$attribute) === false) {
            $this->addError($attribute, 'Укажите корректные дату и время действия.');
        }
    }

    public function beforeSave($insert): bool
    {
        $this->updated_at = gmdate('Y-m-d H:i:sP');
        return parent::beforeSave($insert);
    }

    public function getLead()
    {
        return $this->hasOne(Lead::class, ['id' => 'lead_id']);
    }
}
