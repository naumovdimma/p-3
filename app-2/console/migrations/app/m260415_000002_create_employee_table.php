<?php

use yii\db\Migration;

class m260415_000002_create_employee_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%employee}}', [
            'id' => $this->primaryKey(),
            'name' => $this->string(255)->notNull(),
            'primary_role' => $this->string(50)->notNull(),
            'email' => $this->string(255)->defaultValue(null),
            'phone' => $this->string(50)->defaultValue(null),
            'avatar' => $this->string(500)->defaultValue(null),
            'user_id' => $this->integer()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_employee_user', '{{%employee}}', 'user_id', '{{%user}}', 'id', 'SET NULL');
        $this->createIndex('idx_employee_role', '{{%employee}}', 'primary_role');
    }

    public function safeDown()
    {
        $this->dropTable('{{%employee}}');
    }
}
