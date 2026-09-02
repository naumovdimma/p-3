<?php

use yii\db\Migration;

/** Gives generated tasks an identity independent of their display text. */
class m260902_900002_add_task_system_key extends Migration
{
    public function safeUp()
    {
        $task = '{{%task}}';
        $schema = $this->db->getSchema()->getTableSchema($task, true);
        if (!isset($schema->columns['system_key'])) {
            $this->addColumn($task, 'system_key', $this->string(255)->null());
        }

        // Existing generated rows predate the key. The tuple is a stable
        // fallback and is only assigned to system rows, never manual tasks.
        $this->db->createCommand(
            "UPDATE {$task} SET system_key = 'legacy:' || project_id || ':' || stage || ':' || normalized_title || ':' || assignee_role " .
            "WHERE is_manual = FALSE AND system_key IS NULL AND visibility = 'active'"
        )->execute();

        $this->db->createCommand(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_task_active_system_key ON {$task} (system_key) " .
            "WHERE system_key IS NOT NULL AND visibility = 'active'"
        )->execute();
    }

    public function safeDown()
    {
        $this->dropIndex('uq_task_active_system_key', '{{%task}}');
        $this->dropColumn('{{%task}}', 'system_key');
    }
}
