<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;

class ProjectAssignee extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%project_assignee}}';
    }

    public function rules(): array
    {
        return [
            [['project_id', 'employee_id', 'role_slot'], 'required'],
            [['project_id', 'employee_id'], 'integer'],
            ['role_slot', 'string', 'max' => 50],
        ];
    }

    public function getEmployee(): ActiveQuery
    {
        return $this->hasOne(Employee::class, ['id' => 'employee_id']);
    }

    public function fields(): array
    {
        $fields = parent::fields();
        return $fields;
    }

    public function extraFields(): array
    {
        return ['employee'];
    }

    public function toArray(array $fields = [], array $expand = [], $recursive = true): array
    {
        $data = parent::toArray($fields, $expand, $recursive);
        // Always include employee when loaded (eager or via expand)
        if ($this->isRelationPopulated('employee') && !isset($data['employee'])) {
            $emp = $this->employee;
            if ($emp) {
                $data['employee'] = $emp->toArray();
            }
        }
        return $data;
    }
}
