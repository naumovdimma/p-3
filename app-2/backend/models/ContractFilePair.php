<?php

namespace backend\models;

use yii\db\ActiveRecord;

class ContractFilePair extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%contract_file_pair}}';
    }

    public function rules(): array
    {
        return [
            [['request_id', 'payload_hash', 'entity_type', 'entity_id', 'pdf_file_id', 'docx_file_id'], 'required'],
            [['entity_id', 'pdf_file_id', 'docx_file_id'], 'integer'],
            ['request_id', 'string', 'max' => 36],
            ['payload_hash', 'string', 'length' => 64],
            ['entity_type', 'string', 'max' => 50],
        ];
    }

    public function getPdfFile()
    {
        return $this->hasOne(File::class, ['id' => 'pdf_file_id']);
    }

    public function getDocxFile()
    {
        return $this->hasOne(File::class, ['id' => 'docx_file_id']);
    }
}
