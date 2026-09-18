<?php

namespace backend\models;

use backend\services\ProjectStorageService;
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

    /**
     * Keep the storage object reference private to the database while exposing
     * a short-lived signed URL to authenticated API consumers.
     */
    public function fields(): array
    {
        $fields = parent::fields();
        $fields['path'] = static function (self $model): string {
            return ProjectStorageService::resolveDownloadPath($model->path);
        };
        return $fields;
    }
}
