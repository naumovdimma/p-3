<?php

use yii\db\Migration;

class m260415_000008_create_task_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%task}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->notNull(),
            'parent_id' => $this->integer()->defaultValue(null),
            'title' => $this->string(500)->notNull(),
            'description' => $this->text()->defaultValue(null),
            'assignee_role' => $this->string(50)->notNull(),
            'status' => $this->string(20)->notNull()->defaultValue('todo'),
            'priority' => $this->string(20)->notNull()->defaultValue('medium'),
            'deadline' => $this->date()->defaultValue(null),
            'stage' => $this->string(50)->notNull(),
            'is_manual' => $this->boolean()->notNull()->defaultValue(false),
            'created_by' => $this->string(255)->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_task_project', '{{%task}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->addForeignKey('fk_task_parent', '{{%task}}', 'parent_id', '{{%task}}', 'id', 'CASCADE');
        $this->createIndex('idx_task_project', '{{%task}}', 'project_id');
        $this->createIndex('idx_task_stage', '{{%task}}', 'stage');
        $this->createIndex('idx_task_assignee', '{{%task}}', 'assignee_role');
        $this->createIndex('idx_task_status', '{{%task}}', 'status');
    }

    public function safeDown()
    {
        $this->dropTable('{{%task}}');
    }
}
