<?php

use yii\db\Migration;

class m260415_000011_create_questionnaire_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%questionnaire}}', [
            'id' => $this->primaryKey(),
            'project_id' => $this->integer()->notNull()->unique(),
            'data' => 'JSON NULL',
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->addForeignKey('fk_questionnaire_project', '{{%questionnaire}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
    }

    public function safeDown()
    {
        $this->dropTable('{{%questionnaire}}');
    }
}
