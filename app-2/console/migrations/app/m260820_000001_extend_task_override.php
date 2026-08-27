<?php

use yii\db\Migration;

/**
 * Generalizes {{%task_status_override}} into a full override record for
 * auto-generated (pattern) tasks which have no row in {{%task}}:
 *   - deadline     — per-task deadline override
 *   - subtasks     — JSON array of subtask objects
 *   - attachments  — JSON array of attachment descriptors
 *
 * Previously these three lived only in the browser's localStorage, so each
 * user saw a different picture. Now they are shared server-side.
 */
class m260820_000001_extend_task_override extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%task_status_override}}', 'deadline', $this->date()->defaultValue(null));
        $this->addColumn('{{%task_status_override}}', 'subtasks', $this->text()->defaultValue(null));
        $this->addColumn('{{%task_status_override}}', 'attachments', $this->text()->defaultValue(null));
        // status is no longer mandatory: a row may exist only to hold a deadline
        $this->alterColumn('{{%task_status_override}}', 'status', $this->string(20)->defaultValue(null));
    }

    public function safeDown()
    {
        $this->dropColumn('{{%task_status_override}}', 'deadline');
        $this->dropColumn('{{%task_status_override}}', 'subtasks');
        $this->dropColumn('{{%task_status_override}}', 'attachments');
    }
}
