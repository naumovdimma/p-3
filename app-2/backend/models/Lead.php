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
            ['work_directions', 'validateWorkDirections'],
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
        $fields['work_directions'] = static function ($model): array {
            $value = $model->work_directions;
            if (is_array($value)) {
                return $value;
            }
            $decoded = json_decode((string) $value, true);
            return is_array($decoded) ? $decoded : [];
        };
        // Expose generated request number based on auto-increment id (starts from 1).
        $fields['request_number'] = function ($model) {
            return 'LD-' . str_pad((string)$model->id, 4, '0', STR_PAD_LEFT);
        };
        return $fields;
    }

    public function validateWorkDirections(string $attribute): void
    {
        $value = $this->$attribute;
        if (is_string($value)) {
            $value = json_decode($value, true);
        }
        if (!is_array($value)) {
            $this->addError($attribute, 'Выберите одно или несколько направлений работ.');
            return;
        }
        $allowed = ['oso_rso', 'sps', 'soue', 'rspi', 'channels', 'maintenance', 'other'];
        foreach ($value as $item) {
            if (!is_string($item) || !in_array($item, $allowed, true)) {
                $this->addError($attribute, 'Указано неизвестное направление работ.');
                return;
            }
        }
    }

    public function beforeValidate(): bool
    {
        if ($this->work_directions === null || $this->work_directions === '') {
            $this->work_directions = [];
        }
        return parent::beforeValidate();
    }

    public function beforeSave($insert): bool
    {
        if ($this->isAttributeChanged('work_direction') && !$this->isAttributeChanged('work_directions')) {
            $this->work_directions = $this->work_direction ? [$this->work_direction] : [];
        }
        if (is_array($this->work_directions)) {
            $directions = array_values(array_unique($this->work_directions));
            $this->work_directions = json_encode($directions, JSON_UNESCAPED_UNICODE);
            $this->work_direction = $directions[0] ?? null;
        }
        return parent::beforeSave($insert);
    }
}
