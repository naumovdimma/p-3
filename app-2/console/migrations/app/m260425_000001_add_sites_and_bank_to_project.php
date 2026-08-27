<?php

use yii\db\Migration;

class m260425_000001_add_sites_and_bank_to_project extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%project}}', 'client_inn', $this->string(20)->defaultValue(null));
        $this->addColumn('{{%project}}', 'client_bik', $this->string(20)->defaultValue(null));
        $this->addColumn('{{%project}}', 'client_account', $this->string(30)->defaultValue(null));
        $this->addColumn('{{%project}}', 'sites', $this->text()->defaultValue(null));
    }

    public function safeDown()
    {
        $this->dropColumn('{{%project}}', 'sites');
        $this->dropColumn('{{%project}}', 'client_account');
        $this->dropColumn('{{%project}}', 'client_bik');
        $this->dropColumn('{{%project}}', 'client_inn');
    }
}
