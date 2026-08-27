<?php

use yii\db\Migration;

class m260423_000002_add_project_id_to_lead extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%lead}}', 'project_id', $this->integer()->defaultValue(null));
        $this->createIndex('idx_lead_project_id', '{{%lead}}', 'project_id');
        $this->addForeignKey(
            'fk_lead_project_id',
            '{{%lead}}',
            'project_id',
            '{{%project}}',
            'id',
            'SET NULL',
            'CASCADE'
        );
    }

    public function safeDown()
    {
        $this->dropForeignKey('fk_lead_project_id', '{{%lead}}');
        $this->dropIndex('idx_lead_project_id', '{{%lead}}');
        $this->dropColumn('{{%lead}}', 'project_id');
    }
}
