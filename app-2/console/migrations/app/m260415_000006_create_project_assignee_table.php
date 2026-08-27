<?php

use yii\db\Migration;

class m260415_000006_create_project_assignee_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%project_assignee}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->notNull(),
            'employee_id' => $this->integer()->notNull(),
            'role_slot' => $this->string(50)->notNull(),
        ], $tableOptions);

        $this->addForeignKey('fk_assignee_project', '{{%project_assignee}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->addForeignKey('fk_assignee_employee', '{{%project_assignee}}', 'employee_id', '{{%employee}}', 'id', 'CASCADE');
        $this->createIndex('idx_assignee_unique', '{{%project_assignee}}', ['project_id', 'role_slot'], true);
    }

    public function safeDown()
    {
        $this->dropTable('{{%project_assignee}}');
    }
}
