<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\JsonExpression;

class Employee extends ActiveRecord
{
    /** Рабочие функции используют те же коды, что и роли доступа CRM. */
    public const ROLES = [
        'director', 'deputy_director', 'chief_accountant', 'accountant', 'tech_director',
        'engineer', 'head_manager', 'object_manager', 'designer', 'supply',
        'tender_specialist', 'commissioning_engineer', 'service_engineer',
        'installation_team', 'admin', 'agent',
    ];

    public static function tableName(): string
    {
        return '{{%employee}}';
    }

    public function rules(): array
    {
        return [
            [['name', 'primary_role'], 'required'],
            ['name', 'string', 'max' => 255],
            ['primary_role', 'string', 'max' => 50],
            ['email', 'string', 'max' => 255],
            ['email', 'email'],
            ['phone', 'string', 'max' => 50],
            ['avatar', 'string', 'max' => 500],
            ['user_id', 'integer'],
            ['is_active', 'boolean'],
            ['is_active', 'default', 'value' => true],
            ['job_functions', 'validateJobFunctions'],
        ];
    }

    public function fields(): array
    {
        return [
            'id',
            'name',
            'role' => 'primary_role',
            'email',
            'phone',
            'avatar',
            'is_active' => static fn($model): bool => (bool) $model->is_active,
            'job_functions' => static fn($model): array => self::functionList($model->job_functions),
        ];
    }

    private static function functionList($value): array
    {
        if ($value instanceof JsonExpression) {
            $value = $value->getValue();
        }
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            $value = is_array($decoded) ? $decoded : [];
        }
        if (!is_array($value)) {
            return [];
        }
        $out = [];
        foreach ($value as $item) {
            if (is_string($item) && in_array($item, self::ROLES, true) && !in_array($item, $out, true)) {
                $out[] = $item;
            }
        }
        return $out;
    }

    public function validateJobFunctions(string $attribute): void
    {
        $value = $this->$attribute;
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            $value = is_array($decoded) ? $decoded : [];
        }
        if (!is_array($value)) {
            $this->addError($attribute, 'Некорректный список рабочих функций.');
            return;
        }
        foreach ($value as $item) {
            if (!is_string($item) || !in_array($item, self::ROLES, true)) {
                $this->addError($attribute, 'Указана неизвестная рабочая функция.');
                return;
            }
        }
    }

    public function beforeValidate(): bool
    {
        if ($this->job_functions === null || $this->job_functions === '') {
            $this->job_functions = [];
        }
        return parent::beforeValidate();
    }

    public function beforeSave($insert): bool
    {
        // Access role stays the single primary_role; functions are additional
        // working roles of the same person and never replace the access matrix.
        // JsonExpression записывает настоящий jsonb-массив вместо строки с JSON.
        $this->job_functions = new JsonExpression(self::functionList($this->job_functions));
        return parent::beforeSave($insert);
    }

    public function afterSave($insert, $changedAttributes)
    {
        if ($this->job_functions instanceof JsonExpression) {
            $this->job_functions = json_encode($this->job_functions->getValue(), JSON_UNESCAPED_UNICODE);
        }
        parent::afterSave($insert, $changedAttributes);
    }
}
