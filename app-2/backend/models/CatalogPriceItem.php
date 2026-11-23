<?php

namespace backend\models;

use yii\db\ActiveRecord;

class CatalogPriceItem extends ActiveRecord
{
    public static function tableName(): string { return '{{%catalog_price_item}}'; }

    public function rules(): array
    {
        return [
            [['code', 'name', 'category', 'unit', 'price', 'status'], 'required'],
            [['price'], 'number'],
            [['sort_order'], 'integer'],
            [['is_monthly'], 'boolean'],
            [['cp_saved_at'], 'safe'],
            [['code'], 'string', 'max' => 80],
            [['name'], 'string', 'max' => 500],
            [['category'], 'string', 'max' => 80],
            [['unit'], 'string', 'max' => 50],
            [['vat_note'], 'string', 'max' => 255],
            [['status'], 'in', 'range' => ['draft', 'published', 'archived']],
        ];
    }
}
