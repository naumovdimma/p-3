<?php

use yii\db\Migration;

/**
 * Drops FKs on {{%comment}}.project_id and {{%comment}}.task_id so comments
 * can be attached to virtual namespaces (e.g. monthly projects use an offset
 * project_id of 9_000_000 + id, which does not exist in {{%project}}).
 */
class m260502_000001_drop_comment_fks extends Migration
{
    public function safeUp()
    {
        // PostgreSQL aborts the transaction even if a missing constraint is caught.
        $keys = $this->db->getTableSchema('{{%comment}}', true)->foreignKeys;
        foreach (['fk_comment_project', 'fk_comment_task'] as $name) {
            if (isset($keys[$name])) {
                $this->dropForeignKey($name, '{{%comment}}');
            }
        }
    }

    public function safeDown()
    {
        $this->addForeignKey('fk_comment_project', '{{%comment}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
    }
}
