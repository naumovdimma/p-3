<?php

use yii\db\Migration;

class m260415_000004_create_project_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%project}}', [
            'id' => $this->primaryKey(),
            'request_number' => $this->string(50)->notNull()->unique(),
            'title' => $this->string(255)->notNull(),
            'client_name' => $this->string(255)->notNull(),
            'client_phone' => $this->string(50)->defaultValue(null),
            'client_email' => $this->string(255)->defaultValue(null),
            'client_comment' => $this->text()->defaultValue(null),
            'lead_channel' => $this->string(50)->defaultValue('phone'),
            'address' => $this->text()->defaultValue(null),
            'priority' => $this->string(20)->notNull()->defaultValue('medium'),
            'column' => $this->string(50)->notNull()->defaultValue('incoming'),
            'deadline' => $this->date()->defaultValue(null),
            'notes' => $this->text()->defaultValue(null),
            'lead_id' => $this->integer()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_project_lead', '{{%project}}', 'lead_id', '{{%lead}}', 'id', 'SET NULL');
        $this->createIndex('idx_project_column', '{{%project}}', 'column');
        $this->createIndex('idx_project_priority', '{{%project}}', 'priority');
    }

    public function safeDown()
    {
        $this->dropTable('{{%project}}');
    }
}
