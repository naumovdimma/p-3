<?php

use yii\db\Migration;

/**
 * Ручные задачи договоров ТО хранятся в таблице task с project_id = 9_000_000 + id
 * договора, поэтому внешний ключ на project снимается.
 */
class m260826_000001_task_allow_monthly_project extends Migration
{
    public function safeUp()
    {
        try {
            $this->dropForeignKey('fk_task_project', '{{%task}}');
        } catch (\Throwable $e) {
            echo "fk_task_project already absent\n";
        }
    }

    public function safeDown()
    {
        $this->delete('{{%task}}', ['>=', 'project_id', 9000000]);
        $this->addForeignKey('fk_task_project', '{{%task}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
    }
}
