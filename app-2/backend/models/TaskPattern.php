<?php

namespace backend\models;

use yii\db\ActiveRecord;

class TaskPattern extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%task_pattern}}';
    }

    public function rules(): array
    {
        return [
            [['stage', 'title', 'assignee_role'], 'required'],
            ['stage', 'string', 'max' => 50],
            ['title', 'string', 'max' => 500],
            ['description', 'string'],
            ['assignee_role', 'string', 'max' => 50],
            ['priority', 'in', 'range' => ['low', 'medium', 'high', 'critical']],
            ['priority', 'default', 'value' => 'medium'],
            ['completion_type', 'in', 'range' => ['auto', 'manual']],
            ['completion_type', 'default', 'value' => 'manual'],
            ['days_offset', 'integer'],
            ['sort_order', 'integer'],
            ['sort_order', 'default', 'value' => 0],
            ['blocking', 'boolean'],
            ['blocking', 'default', 'value' => false],
            ['is_active', 'boolean'],
            ['is_active', 'default', 'value' => true],
            ['condition_field', 'string', 'max' => 100],
            ['condition_value', 'string', 'max' => 255],
        ];
    }
}
