<?php

namespace backend\models;

use yii\db\ActiveRecord;

/**
 * Server-side override record for auto-generated / pattern tasks that have no
 * row in {{%task}}. Holds status, deadline, subtasks and attachments so every
 * user sees the same state (previously these lived in localStorage).
 *
 * Primary key = task_id (string identifier from frontend, e.g. "42-at3b").
 */
class TaskStatusOverride extends ActiveRecord
{
    private const JSON_FIELDS = ['subtasks', 'attachments'];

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
            [['task_id'], 'required'],
            ['task_id', 'string', 'max' => 191],
            ['status', 'in', 'range' => ['todo', 'in_progress', 'done'], 'skipOnEmpty' => true],
            ['deadline', 'date', 'format' => 'php:Y-m-d', 'skipOnEmpty' => true],
            [['subtasks', 'attachments'], 'safe'],
            ['updated_by', 'string', 'max' => 100],
        ];
    }

    public function beforeSave($insert): bool
    {
        foreach (self::JSON_FIELDS as $f) {
            if (!$this->hasAttribute($f)) {
                continue;
            }
            if (is_array($this->$f)) {
                $this->$f = json_encode($this->$f, JSON_UNESCAPED_UNICODE);
            }
        }
        return parent::beforeSave($insert);
    }

    public function afterFind(): void
    {
        parent::afterFind();
        foreach (self::JSON_FIELDS as $f) {
            if (!$this->hasAttribute($f)) {
                continue;
            }
            if (is_string($this->$f) && $this->$f !== '') {
                $decoded = json_decode($this->$f, true);
                if (is_array($decoded)) {
                    $this->$f = $decoded;
                }
            }
        }
    }

    public function fields(): array
    {
        return [
            'task_id',
            'status',
            'deadline',
            'subtasks' => fn($m) => $m->hasAttribute('subtasks') && is_array($m->subtasks) ? $m->subtasks : [],
            'attachments' => fn($m) => $m->hasAttribute('attachments') && is_array($m->attachments) ? $m->attachments : [],
            'updated_by',
            'updated_at',
        ];
    }

    /** True when the row carries no meaningful data and can be deleted. */
    public function isEmptyRecord(): bool
    {
        return empty($this->status)
            && empty($this->deadline)
            && (!$this->hasAttribute('subtasks') || empty($this->subtasks))
            && (!$this->hasAttribute('attachments') || empty($this->attachments));
    }
}
