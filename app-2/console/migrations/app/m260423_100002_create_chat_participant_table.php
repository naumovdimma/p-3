<?php

use yii\db\Migration;

class m260423_100002_create_chat_participant_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%chat_participant}}', [
            'id' => $this->primaryKey(),
            'conversation_id' => $this->integer()->notNull(),
            'user_id' => $this->integer()->notNull(),
            'role' => $this->string(20)->notNull()->defaultValue('member'), // owner | member
            'last_read_message_id' => $this->integer()->defaultValue(null),
            'muted' => $this->boolean()->notNull()->defaultValue(false),
            'joined_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey(
            'fk_chat_part_conv',
            '{{%chat_participant}}',
            'conversation_id',
            '{{%chat_conversation}}',
            'id',
            'CASCADE'
        );
        $this->addForeignKey(
            'fk_chat_part_user',
            '{{%chat_participant}}',
            'user_id',
            '{{%user}}',
            'id',
            'CASCADE'
        );
        $this->createIndex(
            'uq_chat_part_conv_user',
            '{{%chat_participant}}',
            ['conversation_id', 'user_id'],
            true
        );
        $this->createIndex('idx_chat_part_user', '{{%chat_participant}}', 'user_id');
    }

    public function safeDown()
    {
        $this->dropTable('{{%chat_participant}}');
    }
}
