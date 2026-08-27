<?php

namespace backend\models;

use yii\db\ActiveRecord;

class ProjectTimeline extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%project_timeline}}';
    }

    public function rules(): array
    {
        return [
            [['project_id', 'action'], 'required'],
            ['project_id', 'integer'],
            ['action', 'string', 'max' => 255],
            ['from_column', 'string', 'max' => 50],
            ['to_column', 'string', 'max' => 50],
            ['user_name', 'string', 'max' => 255],
        ];
    }
}
