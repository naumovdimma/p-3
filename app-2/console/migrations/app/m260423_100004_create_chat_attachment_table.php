<?php

use yii\db\Migration;

class m260423_100004_create_chat_attachment_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%chat_attachment}}', [
            'id' => $this->primaryKey(),
            'message_id' => $this->integer()->defaultValue(null), // nullable: pre-uploaded then linked on send
            'uploaded_by' => $this->integer()->defaultValue(null),
            'name' => $this->string(500)->notNull(),
            'size' => $this->integer()->notNull()->defaultValue(0),
            'mime' => $this->string(150)->defaultValue(null),
            'path' => $this->string(1000)->notNull(), // relative, e.g. /uploads/chat/2026/04/abc_file.pdf
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey(
            'fk_chat_att_msg',
            '{{%chat_attachment}}',
            'message_id',
            '{{%chat_message}}',
            'id',
            'CASCADE'
        );
        $this->addForeignKey(
            'fk_chat_att_user',
            '{{%chat_attachment}}',
            'uploaded_by',
            '{{%user}}',
            'id',
            'SET NULL'
        );
        $this->createIndex('idx_chat_att_message', '{{%chat_attachment}}', 'message_id');
    }

    public function safeDown()
    {
        $this->dropTable('{{%chat_attachment}}');
    }
}
