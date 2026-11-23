<?php

use yii\db\Migration;

/**
 * Positions saved from the КП constructor need two catalog flags:
 *  - is_monthly keeps the recurring/one-time nature the CP line had when it
 *    was stored, instead of inferring it from a category name;
 *  - cp_saved_at marks rows added or changed from the CP constructor so the
 *    "Из КП" price section lists exactly those positions.
 */
class m261120_000001_add_cp_price_fields extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%catalog_price_item}}', 'is_monthly', $this->boolean()->notNull()->defaultValue(false));
        $this->addColumn('{{%catalog_price_item}}', 'cp_saved_at', $this->dateTime());
        // Existing recurring services keep the billing period they had before.
        $this->update(
            '{{%catalog_price_item}}',
            ['is_monthly' => true],
            ['in', 'category', ['price-maintenance', 'price-channels']],
        );
        $this->createIndex('idx_catalog_price_cp_saved', '{{%catalog_price_item}}', 'cp_saved_at');
    }

    public function safeDown()
    {
        $this->dropIndex('idx_catalog_price_cp_saved', '{{%catalog_price_item}}');
        $this->dropColumn('{{%catalog_price_item}}', 'cp_saved_at');
        $this->dropColumn('{{%catalog_price_item}}', 'is_monthly');
    }
}
