<?php
namespace backend\models;
use yii\db\ActiveRecord;
class LegalEntity extends ActiveRecord
{
    public static function tableName(): string { return '{{%legal_entity}}'; }
    public function rules(): array { return [
        [['name', 'inn'], 'required'], ['status', 'in', 'range' => ['draft','published','archived']], ['status','default','value'=>'draft'],
        [['is_default'], 'boolean'], [['sort_order'], 'integer'],
        [['name','full_name','inn','kpp','ogrn','address','phone','email','bank_name','bik','account','corr_account','signer_title','signer_name','vat_note','note'], 'string', 'max' => 500],
    ]; }
    public function beforeSave($insert): bool { if (!parent::beforeSave($insert)) return false; $this->updated_at = gmdate('Y-m-d H:i:s'); if ($insert) $this->created_at = gmdate('Y-m-d H:i:s'); return true; }
}
