<?php

use yii\db\Migration;

/** Adds a non-destructive polymorphic target namespace and backfills legacy rows. */
class m260828_000001_unify_comment_targets extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%comment}}', 'entity_type', $this->string(32)->defaultValue(null));
        $this->addColumn('{{%comment}}', 'entity_id', $this->integer()->defaultValue(null));
        // Some archived task labels are non-numeric (for example manual-1) and
        // have no matching task row. Keep those comments in their confirmed
        // project namespace rather than inventing a task target.
        $this->execute("UPDATE {{%comment}} SET entity_type = CASE WHEN task_id ~ '^[0-9]+$' THEN 'task' ELSE 'project' END, entity_id = CASE WHEN task_id ~ '^[0-9]+$' THEN task_id::integer ELSE project_id::integer END WHERE entity_type IS NULL OR entity_id IS NULL");
        $this->createIndex('idx_comment_entity', '{{%comment}}', ['entity_type', 'entity_id']);
        $this->createIndex('idx_comment_project_entity', '{{%comment}}', ['entity_type', 'entity_id', 'created_at']);
    }

    public function safeDown()
    {
        $this->dropIndex('idx_comment_project_entity', '{{%comment}}');
        $this->dropIndex('idx_comment_entity', '{{%comment}}');
        $this->dropColumn('{{%comment}}', 'entity_id');
        $this->dropColumn('{{%comment}}', 'entity_type');
    }
}
