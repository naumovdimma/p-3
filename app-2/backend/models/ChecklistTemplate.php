<?php
namespace backend\models;
use yii\db\ActiveRecord;
class ChecklistTemplate extends ActiveRecord
{
    public static function tableName(): string { return '{{%checklist_template}}'; }
    public function rules(): array { return [[['name','system'], 'required'], ['status','in','range'=>['draft','published','archived']], ['status','default','value'=>'draft'], ['sort_order','integer'], ['name','string','max'=>255], ['system','string','max'=>80]]; }
    public function getItems() { return $this->hasMany(ChecklistItem::class, ['template_id'=>'id'])->orderBy(['sort_order'=>SORT_ASC,'id'=>SORT_ASC]); }
    public function fields(): array { return array_merge(parent::fields(), ['items' => fn() => $this->items]); }
    public function beforeSave($insert): bool { if (!parent::beforeSave($insert)) return false; $this->updated_at=gmdate('Y-m-d H:i:s'); if ($insert) $this->created_at=gmdate('Y-m-d H:i:s'); return true; }
}
