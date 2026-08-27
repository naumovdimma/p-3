<?php

use yii\db\Migration;

/**
 * Связь адреса договора ТО с паспортом объекта (реестр «Объекты»).
 */
class m260813_000002_add_object_id_to_monthly_address extends Migration
{
    public function safeUp(): void
    {
        $this->addColumn('{{%monthly_address}}', 'object_id', $this->integer()->defaultValue(null));
        $this->createIndex('idx_monthly_address_object', '{{%monthly_address}}', 'object_id');
        $this->addForeignKey(
            'fk_monthly_address_object',
            '{{%monthly_address}}',
            'object_id',
            '{{%object_passport}}',
            'id',
            'SET NULL'
        );
    }

    public function safeDown(): void
    {
        $this->dropForeignKey('fk_monthly_address_object', '{{%monthly_address}}');
        $this->dropIndex('idx_monthly_address_object', '{{%monthly_address}}');
        $this->dropColumn('{{%monthly_address}}', 'object_id');
    }
}
