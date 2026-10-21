<?php

namespace backend\models;

use yii\db\ActiveRecord;

class FinancePlan extends ActiveRecord
{
    public const STATUS_PLANNED = 'planned';
    public const STATUS_CANCELLED = 'cancelled';

    public static function tableName(): string
    {
        return '{{%finance_plan}}';
    }

    public function rules(): array
    {
        return [
            [['direction', 'counterparty', 'purpose', 'project_name', 'amount', 'planned_date'], 'required'],
            ['direction', 'in', 'range' => ['income', 'expense']],
            [['counterparty', 'project_name'], 'string', 'max' => 255],
            ['purpose', 'string', 'max' => 2000],
            ['contract_no', 'string', 'max' => 100],
            ['amount', 'number', 'min' => 0.01],
            ['planned_date', 'date', 'format' => 'php:Y-m-d'],
            ['status', 'in', 'range' => [self::STATUS_PLANNED, self::STATUS_CANCELLED]],
            [['created_by', 'updated_by'], 'integer'],
        ];
    }

    public function fields(): array
    {
        return [
            'id', 'direction', 'counterparty', 'purpose', 'project_name', 'contract_no',
            'amount', 'planned_date', 'status', 'created_at', 'updated_at',
        ];
    }

    public function beforeSave($insert): bool
    {
        $this->updated_at = gmdate('Y-m-d H:i:s');
        return parent::beforeSave($insert);
    }
}
