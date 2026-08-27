<?php

use yii\db\Migration;

class m260417_000001_add_agent_fields_to_lead extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%lead}}', 'is_agent', $this->boolean()->notNull()->defaultValue(false));
        $this->addColumn('{{%lead}}', 'agent_user_id', $this->integer()->defaultValue(null));
        $this->createIndex('idx_lead_is_agent', '{{%lead}}', 'is_agent');
        $this->createIndex('idx_lead_agent_user_id', '{{%lead}}', 'agent_user_id');
    }

    public function safeDown()
    {
        $this->dropIndex('idx_lead_agent_user_id', '{{%lead}}');
        $this->dropIndex('idx_lead_is_agent', '{{%lead}}');
        $this->dropColumn('{{%lead}}', 'agent_user_id');
        $this->dropColumn('{{%lead}}', 'is_agent');
    }
}
