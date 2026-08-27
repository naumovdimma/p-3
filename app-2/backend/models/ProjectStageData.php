<?php

namespace backend\models;

use yii\db\ActiveRecord;

class ProjectStageData extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%project_stage_data}}';
    }

    public function rules(): array
    {
        return [
            [['project_id', 'stage'], 'required'],
            ['project_id', 'integer'],
            ['stage', 'string', 'max' => 50],
            ['data', 'safe'],
        ];
    }

    public function beforeSave($insert): bool
    {
        if (is_array($this->data)) {
            $this->data = json_encode($this->data, JSON_UNESCAPED_UNICODE);
        }
        return parent::beforeSave($insert);
    }

    public function afterFind(): void
    {
        parent::afterFind();
        if (is_string($this->data)) {
            $this->data = json_decode($this->data, true);
        }
    }
}
