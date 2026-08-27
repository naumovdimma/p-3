<?php

use yii\db\Migration;

class m260423_100003_create_chat_message_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%chat_message}}', [
            'id' => $this->primaryKey(),
            'conversation_id' => $this->integer()->notNull(),
            'author_id' => $this->integer()->notNull(),
            'text' => $this->text()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'edited_at' => $this->timestamp()->defaultValue(null),
            'deleted_at' => $this->timestamp()->defaultValue(null),
        ], $tableOptions);

        $this->addForeignKey(
            'fk_chat_msg_conv',
            '{{%chat_message}}',
            'conversation_id',
            '{{%chat_conversation}}',
            'id',
            'CASCADE'
        );
        $this->addForeignKey(
            'fk_chat_msg_author',
            '{{%chat_message}}',
            'author_id',
            '{{%user}}',
            'id',
            'CASCADE'
        );
        $this->createIndex('idx_chat_msg_conv_created', '{{%chat_message}}', ['conversation_id', 'created_at']);
    }

    public function safeDown()
    {
        $this->dropTable('{{%chat_message}}');
    }
}
