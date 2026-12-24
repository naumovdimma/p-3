<?php

use yii\db\Migration;

class m260415_000005_create_project_stage_data_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%project_stage_data}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->notNull(),
            'stage' => $this->string(50)->notNull(),
            'data' => 'JSON NULL',
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_stage_data_project', '{{%project_stage_data}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->createIndex('idx_stage_data_unique', '{{%project_stage_data}}', ['project_id', 'stage'], true);
    }

    public function safeDown()
    {
        $this->dropTable('{{%project_stage_data}}');
    }
}
