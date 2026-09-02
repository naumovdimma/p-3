<?php

use yii\db\Migration;

/**
 * Canonical task merge schema and the one known duplicate repair.
 *
 * Every operation is guarded so this can also repair a database that already
 * received the earlier implementation without replaying or deleting data.
 */
class m260902_900001_merge_task_duplicates extends Migration
{
    public function safeUp()
    {
        $task = '{{%task}}';
        $schema = $this->db->getSchema()->getTableSchema($task, true);
        if (!$schema) {
            throw new \RuntimeException('Task table must exist before task merge migration');
        }

        foreach ([
            'normalized_title' => $this->string(500)->notNull()->defaultValue(''),
            'visibility' => $this->string(20)->notNull()->defaultValue('active'),
            'merged_into_task_id' => $this->integer()->null(),
        ] as $name => $definition) {
            if (!isset($schema->columns[$name])) {
                $this->addColumn($task, $name, $definition);
                $schema = $this->db->getSchema()->getTableSchema($task, true);
            }
        }

        $this->db->createCommand("UPDATE {$task} SET normalized_title = LOWER(REGEXP_REPLACE(TRIM(title), '\\s+', ' ', 'g')) WHERE normalized_title = '' OR normalized_title IS NULL")->execute();

        if (!$this->foreignKeyExists('fk_task_merged_into')) {
            $this->addForeignKey('fk_task_merged_into', $task, 'merged_into_task_id', $task, 'id', 'SET NULL');
        }

        $canonical = (new \yii\db\Query())->from($task)->where(['id' => 28])->one($this->db);
        $duplicate = (new \yii\db\Query())->from($task)->where(['id' => 16])->one($this->db);
        if ($canonical && $duplicate) {
            $this->update('{{%file}}', [
                'task_id' => 28, 'entity_type' => 'task', 'entity_id' => 28,
                'project_id' => $canonical['project_id'],
            ], ['task_id' => 16]);
            $this->update($task, ['visibility' => 'merged', 'merged_into_task_id' => 28], ['id' => 16]);
        }

        // Repair known duplicates before creating the constraint.  PostgreSQL
        // cannot build the partial unique index while both rows are active.
        if ($this->indexExists('uq_task_active_identity')) {
            $this->dropIndex('uq_task_active_identity', $task);
        }
        $this->db->createCommand(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_task_active_identity ON {$task} " .
            "(project_id, stage, normalized_title, assignee_role) WHERE visibility = 'active'"
        )->execute();
    }

    private function indexExists(string $name): bool
    {
        return (bool) $this->db->createCommand(
            'SELECT 1 FROM pg_indexes WHERE schemaname = current_schema() AND indexname = :name'
        )->bindValue(':name', $name)->queryScalar();
    }

    private function foreignKeyExists(string $name): bool
    {
        return (bool) $this->db->createCommand(
            'SELECT 1 FROM pg_constraint WHERE conname = :name'
        )->bindValue(':name', $name)->queryScalar();
    }

    public function safeDown()
    {
        $this->dropForeignKey('fk_task_merged_into', '{{%task}}');
        $this->dropIndex('uq_task_active_identity', '{{%task}}');
        $this->dropColumn('{{%task}}', 'merged_into_task_id');
        $this->dropColumn('{{%task}}', 'visibility');
        $this->dropColumn('{{%task}}', 'normalized_title');
    }
}
