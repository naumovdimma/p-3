<?php

namespace backend\models;

use yii\db\ActiveRecord;

class Lead extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%lead}}';
    }

    public function rules(): array
    {
        return [
            [['name'], 'required'],
            ['name', 'string', 'max' => 255],
            ['inn', 'string', 'max' => 20],
            ['bik', 'match', 'pattern' => '/^\d{9}$/', 'when' => static fn($model) => $model->bik !== null && $model->bik !== ''],
            ['bik', 'string', 'max' => 9],
            ['account', 'match', 'pattern' => '/^\d{20}$/', 'when' => static fn($model) => $model->account !== null && $model->account !== ''],
            ['account', 'string', 'max' => 20],
            ['phone', 'string', 'max' => 50],
            ['email', 'string', 'max' => 255],
            ['address', 'string'],
            ['source', 'string', 'max' => 50],
            ['channel', 'string', 'max' => 50],
            ['status', 'string', 'max' => 50],
            ['status', 'in', 'range' => ['new', 'called', 'survey_scheduled', 'survey_done', 'cp_issued', 'converted', 'rejected']],
            ['comment', 'string'],
            ['is_agent', 'boolean'],
            ['agent_user_id', 'integer'],
            [['project_id', 'object_id'], 'integer'],
            ['work_direction', 'string', 'max' => 50],
            ['budget_amount', 'number'],
            ['target_deadline', 'date', 'format' => 'php:Y-m-d'],
            ['target_deadline', 'default', 'value' => null],
            ['needs_survey', 'boolean'],
            ['qualification', 'in', 'range' => ['not_qualified', 'qualified', 'unqualified']],
            ['qualification_note', 'string'],

        ];
    }

    public function fields(): array
    {
        $fields = parent::fields();
        // Expose generated request number based on auto-increment id (starts from 1).
        $fields['request_number'] = function ($model) {
            return 'LD-' . str_pad((string)$model->id, 4, '0', STR_PAD_LEFT);
        };
        return $fields;
    }
}
