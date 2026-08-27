<?php

namespace backend\models;

use yii\db\ActiveRecord;

class Role extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%role}}';
    }

    public function rules(): array
    {
        return [
            [['code', 'title'], 'required'],
            ['code', 'string', 'max' => 50],
            ['title', 'string', 'max' => 100],
            ['code', 'unique'],
        ];
    }
}
