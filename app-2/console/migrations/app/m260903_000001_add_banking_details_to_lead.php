<?php

use yii\db\Migration;

class m260903_000001_add_banking_details_to_lead extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%lead}}', 'bik', $this->string(9)->defaultValue(null));
        $this->addColumn('{{%lead}}', 'account', $this->string(20)->defaultValue(null));
    }

    public function safeDown()
    {
        $this->dropColumn('{{%lead}}', 'account');
        $this->dropColumn('{{%lead}}', 'bik');
    }
}
