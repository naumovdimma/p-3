<?php

namespace backend\models;

use yii\db\ActiveRecord;

class Comment extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%comment}}';
    }

    public function rules(): array
    {
        return [
            [['project_id', 'author_name', 'text'], 'required'],
            ['project_id', 'integer'],
            ['task_id', 'string', 'max' => 100],
            ['task_title', 'string', 'max' => 500],
            ['author_name', 'string', 'max' => 255],
            ['author_role', 'string', 'max' => 50],
            ['text', 'string'],
        ];
    }

    public function fields(): array
    {
        $fields = parent::fields();
        $fields['created_at'] = function (self $model) {
            if (!$model->created_at) {
                return null;
            }

            return gmdate(DATE_ATOM, strtotime((string) $model->created_at));
        };

        return $fields;
    }
}
