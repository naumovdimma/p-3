<?php

use yii\db\Migration;

class m260424_000001_create_notification_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%notification}}', [
            'id' => $this->primaryKey(),
            'user_id' => $this->integer()->notNull(),
            // 'task_assigned' | 'chat_message' | future types
            'type' => $this->string(50)->notNull(),
            'title' => $this->string(500)->notNull(),
            'body' => $this->text()->defaultValue(null),
            // Optional in-app link, e.g. '/tasks?task=123' or '/chat?conversation=45'
            'link' => $this->string(500)->defaultValue(null),
            // Generic entity reference for grouping/dedup
            'entity_type' => $this->string(50)->defaultValue(null),
            'entity_id' => $this->integer()->defaultValue(null),
            'is_read' => $this->boolean()->notNull()->defaultValue(false),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey(
            'fk_notification_user',
            '{{%notification}}',
            'user_id',
            '{{%user}}',
            'id',
            'CASCADE'
        );
        $this->createIndex('idx_notification_user_read', '{{%notification}}', ['user_id', 'is_read']);
        $this->createIndex('idx_notification_user_created', '{{%notification}}', ['user_id', 'created_at']);
    }

    public function safeDown()
    {
        $this->dropTable('{{%notification}}');
    }
}
