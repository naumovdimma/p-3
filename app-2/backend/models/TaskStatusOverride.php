<?php

namespace backend\models;

use yii\db\ActiveRecord;

/**
 * Server-side override for auto-generated task statuses.
 * Primary key = task_id (string identifier from frontend, e.g. "42-at3b").
 */
class TaskStatusOverride extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%task_status_override}}';
    }

    public static function primaryKey(): array
    {
        return ['task_id'];
    }

    public function rules(): array
    {
        return [
            [['task_id', 'status'], 'required'],
            ['task_id', 'string', 'max' => 191],
            ['status', 'in', 'range' => ['todo', 'in_progress', 'done']],
            ['updated_by', 'string', 'max' => 100],
        ];
    }
}
