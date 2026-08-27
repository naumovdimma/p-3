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
        try { $this->dropForeignKey('fk_comment_project', '{{%comment}}'); } catch (\Throwable $e) {}
        try { $this->dropForeignKey('fk_comment_task', '{{%comment}}'); } catch (\Throwable $e) {}
    }

    public function safeDown()
    {
        $this->addForeignKey('fk_comment_project', '{{%comment}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
    }
}
