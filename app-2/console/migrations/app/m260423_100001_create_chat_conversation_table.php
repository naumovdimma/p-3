<?php

use yii\db\Migration;

class m260423_100001_create_chat_conversation_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%chat_conversation}}', [
            'id' => $this->primaryKey(),
            'kind' => $this->string(20)->notNull()->defaultValue('direct'), // direct | group
            'title' => $this->string(255)->defaultValue(null),
            'subtitle' => $this->string(255)->defaultValue(null),
            'project_id' => $this->integer()->defaultValue(null),
            'created_by' => $this->integer()->defaultValue(null),
            'last_message_at' => $this->timestamp()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_chat_conv_project', '{{%chat_conversation}}', 'project_id', '{{%project}}', 'id', 'SET NULL');
        $this->addForeignKey('fk_chat_conv_user', '{{%chat_conversation}}', 'created_by', '{{%user}}', 'id', 'SET NULL');
        $this->createIndex('idx_chat_conv_kind', '{{%chat_conversation}}', 'kind');
        $this->createIndex('idx_chat_conv_last_msg', '{{%chat_conversation}}', 'last_message_at');
    }

    public function safeDown()
    {
        $this->dropTable('{{%chat_conversation}}');
    }
}
