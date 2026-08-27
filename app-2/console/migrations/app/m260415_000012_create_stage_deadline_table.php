<?php

use yii\db\Migration;

class m260415_000012_create_stage_deadline_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%stage_deadline}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->notNull(),
            'stage' => $this->string(50)->notNull(),
            'deadline' => $this->date()->notNull(),
        ], $tableOptions);

        $this->addForeignKey('fk_stage_deadline_project', '{{%stage_deadline}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->createIndex('idx_stage_deadline_unique', '{{%stage_deadline}}', ['project_id', 'stage'], true);
    }

    public function safeDown()
    {
        $this->dropTable('{{%stage_deadline}}');
    }
}
