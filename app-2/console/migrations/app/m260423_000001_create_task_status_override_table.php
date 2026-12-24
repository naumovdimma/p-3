<?php

use yii\db\Migration;

/**
 * Stores per-task status overrides for auto-generated and pattern-based tasks
 * which don't have their own row in the {{%task}} table.
 *
 * task_id format: "${projectId}-${atX}" or "${projectId}-pattern-${id}"
 * (matches the IDs produced by generateStageTasks() on the frontend).
 */
class m260423_000001_create_task_status_override_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%task_status_override}}', [
            'task_id' => $this->string(191)->notNull(),
            'status' => $this->string(20)->notNull(),
            'updated_by' => $this->string(100)->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
            'PRIMARY KEY(task_id)',
        ], $tableOptions);

        $this->createIndex('idx_task_status_override_status', '{{%task_status_override}}', 'status');
        $this->createIndex('idx_task_status_override_updated', '{{%task_status_override}}', 'updated_at');
    }

    public function safeDown()
    {
        $this->dropTable('{{%task_status_override}}');
    }
}
