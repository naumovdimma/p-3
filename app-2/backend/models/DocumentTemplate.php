<?php
namespace backend\models;
use yii\db\ActiveRecord;
class DocumentTemplate extends ActiveRecord
{
    public static function tableName(): string { return '{{%document_template}}'; }
    public function rules(): array { return [[['name','type'], 'required'], ['status','in','range'=>['draft','published','archived']], ['status','default','value'=>'draft'], [['name','type'], 'string','max'=>120], ['template_key','string','max'=>80], ['description','string','max'=>2000], ['sort_order','integer']]; }
    public function beforeSave($insert): bool { if (!parent::beforeSave($insert)) return false; $this->updated_at=gmdate('Y-m-d H:i:s'); if ($insert) $this->created_at=gmdate('Y-m-d H:i:s'); return true; }
}
