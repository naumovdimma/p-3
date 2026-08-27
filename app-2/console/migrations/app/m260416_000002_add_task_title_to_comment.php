<?php

use yii\db\Migration;

class m260416_000002_add_task_title_to_comment extends Migration
{
    public function safeUp()
    {
        // Drop FK constraint on task_id since we use auto-generated string task IDs
        $this->dropForeignKey('fk_comment_task', '{{%comment}}');
        
        // Change task_id to string to support auto-generated task IDs
        $this->alterColumn('{{%comment}}', 'task_id', $this->string(100)->defaultValue(null));
        
        // Add task_title column
        $this->addColumn('{{%comment}}', 'task_title', $this->string(500)->defaultValue(null)->after('task_id'));
    }

    public function safeDown()
    {
        $this->dropColumn('{{%comment}}', 'task_title');
        $this->alterColumn('{{%comment}}', 'task_id', $this->integer()->defaultValue(null));
        $this->addForeignKey('fk_comment_task', '{{%comment}}', 'task_id', '{{%task}}', 'id', 'CASCADE');
    }
}
