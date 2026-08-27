<?php

use yii\db\Migration;

class m260415_000007_create_project_timeline_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%project_timeline}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->notNull(),
            'action' => $this->string(255)->notNull(),
            'from_column' => $this->string(50)->defaultValue(null),
            'to_column' => $this->string(50)->defaultValue(null),
            'user_name' => $this->string(255)->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_timeline_project', '{{%project_timeline}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->createIndex('idx_timeline_project', '{{%project_timeline}}', 'project_id');
    }

    public function safeDown()
    {
        $this->dropTable('{{%project_timeline}}');
    }
}
