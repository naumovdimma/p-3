<?php
namespace backend\models;
use yii\db\ActiveRecord;
class ChecklistItem extends ActiveRecord
{
    public static function tableName(): string { return '{{%checklist_item}}'; }
    public function rules(): array { return [[['template_id','title'], 'required'], ['status','in','range'=>['draft','published','archived']], ['status','default','value'=>'draft'], [['template_id','sort_order'], 'integer'], [['requires_photo','requires_serial','hidden_works'], 'boolean'], ['title','string','max'=>500]]; }
    public function beforeSave($insert): bool { if (!parent::beforeSave($insert)) return false; $this->updated_at=gmdate('Y-m-d H:i:s'); if ($insert) $this->created_at=gmdate('Y-m-d H:i:s'); return true; }
}
