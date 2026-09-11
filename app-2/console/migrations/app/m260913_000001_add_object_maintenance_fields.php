<?php

use yii\db\Migration;

/** Additive object identity and maintenance fields. */
class m260913_000001_add_object_maintenance_fields extends Migration
{
    public function safeUp()
    {
        $table = '{{%object_passport}}';
        $this->addColumn($table, 'object_code', $this->string(100)->defaultValue(null));
        $this->addColumn($table, 'responsible_engineer_id', $this->integer()->defaultValue(null));
        $this->addColumn($table, 'maintenance_periodicity', $this->string(100)->defaultValue(null));
        $this->addColumn($table, 'next_maintenance_date', $this->date()->defaultValue(null));
        $this->createIndex('idx_object_passport_code', $table, 'object_code');
        $this->createIndex('idx_object_passport_engineer', $table, 'responsible_engineer_id');
        $this->addForeignKey('fk_object_passport_engineer', $table, 'responsible_engineer_id', '{{%employee}}', 'id', 'SET NULL');
    }

    public function safeDown()
    {
        $table = '{{%object_passport}}';
        $this->dropForeignKey('fk_object_passport_engineer', $table);
        $this->dropIndex('idx_object_passport_engineer', $table);
        $this->dropIndex('idx_object_passport_code', $table);
        $this->dropColumn($table, 'next_maintenance_date');
        $this->dropColumn($table, 'maintenance_periodicity');
        $this->dropColumn($table, 'responsible_engineer_id');
        $this->dropColumn($table, 'object_code');
    }
}
