<?php

namespace backend\models;

use yii\db\ActiveRecord;

class StageDeadline extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%stage_deadline}}';
    }

    public function rules(): array
    {
        return [
            [['project_id', 'stage', 'deadline'], 'required'],
            ['project_id', 'integer'],
            ['stage', 'string', 'max' => 50],
            ['deadline', 'date', 'format' => 'php:Y-m-d'],
        ];
    }
}
