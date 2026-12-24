<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;
use backend\services\InstallerAssignmentService;
use backend\models\Employee;
use backend\models\ProjectAssignee;

class Task extends ActiveRecord
{
    public const VISIBILITY_ACTIVE = 'active';
    public const VISIBILITY_MERGED = 'merged';
    public const MONTHLY_PROJECT_OFFSET = 9_000_000;

    public function isAssignedContractTask(): bool
    {
        return (int) $this->project_id > self::MONTHLY_PROJECT_OFFSET && (int) $this->assignee_employee_id > 0;
    }

    public static function tableName(): string
    {
        return '{{%task}}';
    }

    public function rules(): array
    {
        return [
            [['project_id', 'title', 'assignee_role', 'stage'], 'required'],
            [['project_id', 'parent_id'], 'integer'],
            ['assignee_employee_id', 'integer'],
            ['title', 'string', 'max' => 500],
            ['description', 'string'],
            ['assignee_role', 'string', 'max' => 50],
            ['status', 'in', 'range' => ['todo', 'in_progress', 'done']],
            ['priority', 'in', 'range' => ['low', 'medium', 'high', 'critical']],
            ['deadline', 'date', 'format' => 'php:Y-m-d'],
            ['stage', 'string', 'max' => 50],
            ['is_manual', 'boolean'],
            ['visibility', 'in', 'range' => [self::VISIBILITY_ACTIVE, self::VISIBILITY_MERGED]],
            ['merged_into_task_id', 'integer'],
            ['system_key', 'string', 'max' => 255],
            ['created_by', 'string', 'max' => 255],
        ];
    }

    public static function normalizeTitle(string $title): string
    {
        $title = trim(mb_strtolower($title, 'UTF-8'));
        return preg_replace('/\s+/u', ' ', $title) ?: $title;
    }

    public function beforeValidate(): bool
    {
        if ($this->visibility === null || $this->visibility === '') {
            $this->visibility = self::VISIBILITY_ACTIVE;
        }
        $this->normalized_title = self::normalizeTitle((string) $this->title);
        return parent::beforeValidate();
    }

    public function getSubtasks(): ActiveQuery
    {
        return $this->hasMany(self::class, ['parent_id' => 'id']);
    }

    public function getParent(): ActiveQuery
    {
        return $this->hasOne(self::class, ['id' => 'parent_id']);
    }

    public function getProject(): ActiveQuery
    {
        return $this->hasOne(Project::class, ['id' => 'project_id']);
    }

    public function getComments(): ActiveQuery
    {
        return $this->hasMany(Comment::class, ['entity_id' => 'id'])->andOnCondition(['entity_type' => 'task']);
    }

    public function getFiles(): ActiveQuery
    {
        return $this->hasMany(File::class, ['task_id' => 'id']);
    }

    public function getAssigneeEmployee(): ActiveQuery
    {
        return $this->hasOne(Employee::class, ['id' => 'assignee_employee_id']);
    }

    public function beforeSave($insert): bool
    {
        if (!$this->is_manual && !$this->system_key) {
            $this->system_key = sprintf(
                'legacy:%s:%s:%s:%s',
                $this->project_id,
                $this->stage,
                $this->normalized_title ?: self::normalizeTitle((string) $this->title),
                $this->assignee_role
            );
        }
        if ((int) $this->project_id < self::MONTHLY_PROJECT_OFFSET && InstallerAssignmentService::isInstallationTask($this)) {
            $assignee = ProjectAssignee::findOne(['project_id' => $this->project_id, 'role_slot' => 'installation_team']);
            if ($assignee) $this->assignee_employee_id = $assignee->employee_id;
        }
        return parent::beforeSave($insert);
    }

    public function extraFields(): array
    {
        return ['subtasks', 'project', 'comments', 'files', 'assigneeEmployee'];
    }

    public function afterSave($insert, $changedAttributes)
    {
        parent::afterSave($insert, $changedAttributes);
        if (!$insert) {
            return;
        }
        // Notify all employees whose primary_role matches the task's assignee_role
        try {
            $project = $this->isAssignedContractTask()
                ? MonthlyProject::findOne((int) $this->project_id - self::MONTHLY_PROJECT_OFFSET)
                : Project::findOne($this->project_id);
            $projectName = $project && trim((string) $project->title) !== ''
                ? $project->title
                : ('Проект #' . $this->project_id);
            if ($this->assignee_employee_id) {
                $employee = Employee::findOne((int) $this->assignee_employee_id);
                if ($employee?->user_id) Notification::pushOnce((int) $employee->user_id, 'task_assigned', "Новая задача: {$this->title}", [
                    'body' => $projectName, 'link' => "/tasks?task={$this->id}",
                    'entity_type' => 'task', 'entity_id' => (int) $this->id,
                ]);
            }
            if ($this->isAssignedContractTask()) {
                return;
            }
            $employees = Employee::find()
                ->where(['primary_role' => $this->assignee_role])
                ->andWhere(['not', ['user_id' => null]])
                ->all();
            foreach ($employees as $emp) {
                Notification::push(
                    (int) $emp->user_id,
                    'task_assigned',
                    "Новая задача: {$this->title}",
                    [
                        'body' => $projectName,
                        'link' => "/tasks?task={$this->id}",
                        'entity_type' => 'task',
                        'entity_id' => (int) $this->id,
                    ]
                );
            }
        } catch (\Throwable $e) {
            \Yii::warning('Task notification push failed: ' . $e->getMessage(), __METHOD__);
        }
    }
}
