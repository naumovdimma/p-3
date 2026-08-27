<?php

namespace backend\models;

use yii\db\ActiveRecord;

class Employee extends ActiveRecord
{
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
        ];
    }
}
