<?php

use yii\db\Migration;

class m260415_000003_create_lead_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%lead}}', [
            'id' => $this->primaryKey(),
            'name' => $this->string(255)->notNull(),
            'inn' => $this->string(20)->defaultValue(null),
            'phone' => $this->string(50)->defaultValue(null),
            'email' => $this->string(255)->defaultValue(null),
            'address' => $this->text()->defaultValue(null),
            'source' => $this->string(50)->defaultValue(null),
            'channel' => $this->string(50)->defaultValue('phone'),
            'status' => $this->string(50)->defaultValue('new'),
            'comment' => $this->text()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->createIndex('idx_lead_inn', '{{%lead}}', 'inn');
        $this->createIndex('idx_lead_name', '{{%lead}}', 'name');
    }

    public function safeDown()
    {
        $this->dropTable('{{%lead}}');
    }
}
