<?php

namespace backend\models;

use yii\db\ActiveRecord;

class File extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%file}}';
    }

    public function rules(): array
    {
        return [
            [['entity_type', 'entity_id', 'original_name', 'path'], 'required'],
            [['project_id', 'task_id', 'entity_id', 'size', 'uploaded_by_employee_id', 'folder_id'], 'integer'],
            ['entity_type', 'string', 'max' => 50],
            ['category', 'string', 'max' => 100],
            ['original_name', 'string', 'max' => 500],
            ['path', 'string', 'max' => 1000],
            ['mime_type', 'string', 'max' => 100],
        ];
    }
}
