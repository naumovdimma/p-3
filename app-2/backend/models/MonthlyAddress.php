<?php

namespace backend\models;

use yii\db\ActiveRecord;

class MonthlyAddress extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%monthly_address}}';
    }

    public function rules(): array
    {
        return [
            [['monthly_project_id', 'address'], 'required'],
            [['monthly_project_id', 'sort_order', 'object_id'], 'integer'],
            ['address', 'string', 'max' => 500],
            ['object_type', 'string', 'max' => 100],
            ['sort_order', 'default', 'value' => 0],
        ];
    }
}
