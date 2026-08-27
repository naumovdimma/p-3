<?php

namespace backend\models;

use yii\db\ActiveRecord;

class Questionnaire extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%questionnaire}}';
    }

    public function rules(): array
    {
        return [
            [['project_id'], 'required'],
            ['project_id', 'integer'],
            ['project_id', 'unique'],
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
