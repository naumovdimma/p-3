<?php

use yii\db\Migration;

class m260415_000009_create_comment_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%comment}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->notNull(),
            'task_id' => $this->integer()->defaultValue(null),
            'author_name' => $this->string(255)->notNull(),
            'author_role' => $this->string(50)->defaultValue(null),
            'text' => $this->text()->notNull(),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_comment_project', '{{%comment}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->addForeignKey('fk_comment_task', '{{%comment}}', 'task_id', '{{%task}}', 'id', 'CASCADE');
        $this->createIndex('idx_comment_project', '{{%comment}}', 'project_id');
    }

    public function safeDown()
    {
        $this->dropTable('{{%comment}}');
    }
}
