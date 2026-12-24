<?php

use yii\db\Migration;

class m260421_000001_create_task_pattern_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%task_pattern}}', [
            'id' => $this->primaryKey(),
            'stage' => $this->string(50)->notNull(),
            'title' => $this->string(500)->notNull(),
            'description' => $this->text()->defaultValue(null),
            'assignee_role' => $this->string(50)->notNull(),
            'priority' => $this->string(20)->notNull()->defaultValue('medium'),
            'days_offset' => $this->integer()->defaultValue(null),
            'blocking' => $this->boolean()->notNull()->defaultValue(false),
            'completion_type' => $this->string(20)->notNull()->defaultValue('manual'),
            'condition_field' => $this->string(100)->defaultValue(null),
            'condition_value' => $this->string(255)->defaultValue(null),
            'sort_order' => $this->integer()->notNull()->defaultValue(0),
            'is_active' => $this->boolean()->notNull()->defaultValue(true),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->createIndex('idx_task_pattern_stage', '{{%task_pattern}}', 'stage');
        $this->createIndex('idx_task_pattern_role', '{{%task_pattern}}', 'assignee_role');
        $this->createIndex('idx_task_pattern_active', '{{%task_pattern}}', 'is_active');
    }

    public function safeDown()
    {
        $this->dropTable('{{%task_pattern}}');
    }
}
