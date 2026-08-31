<?php

use yii\db\Migration;

class m260904_000001_add_installer_assignment_to_tasks extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%task}}', 'assignee_employee_id', $this->integer()->null());
        $this->createIndex('idx_task_assignee_employee', '{{%task}}', 'assignee_employee_id');
        $this->addForeignKey('fk_task_assignee_employee', '{{%task}}', 'assignee_employee_id', '{{%employee}}', 'id', 'SET NULL');
    }

    public function safeDown()
    {
        $this->dropForeignKey('fk_task_assignee_employee', '{{%task}}');
        $this->dropIndex('idx_task_assignee_employee', '{{%task}}');
        $this->dropColumn('{{%task}}', 'assignee_employee_id');
    }
}
