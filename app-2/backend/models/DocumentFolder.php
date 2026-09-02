<?php
namespace backend\models;
use yii\db\ActiveRecord;
class DocumentFolder extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%document_folder}}';
    }

    public function rules(): array
    {
        return [
            [['project_id', 'name'], 'required'],
            ['project_id', 'integer'],
            ['name', 'string', 'max' => 80],
        ];
    }
}
