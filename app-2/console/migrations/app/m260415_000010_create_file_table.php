<?php

use yii\db\Migration;

class m260415_000010_create_file_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%file}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->defaultValue(null),
            'task_id' => $this->integer()->defaultValue(null),
            'entity_type' => $this->string(50)->notNull()->defaultValue('project'),
            'entity_id' => $this->integer()->notNull(),
            'category' => $this->string(100)->defaultValue(null),
            'original_name' => $this->string(500)->notNull(),
            'path' => $this->string(1000)->notNull(),
            'mime_type' => $this->string(100)->defaultValue(null),
            'size' => $this->integer()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_file_project', '{{%file}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->addForeignKey('fk_file_task', '{{%file}}', 'task_id', '{{%task}}', 'id', 'CASCADE');
        $this->createIndex('idx_file_entity', '{{%file}}', ['entity_type', 'entity_id']);
    }

    public function safeDown()
    {
        $this->dropTable('{{%file}}');
    }
}
