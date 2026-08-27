<?php

use yii\db\Migration;

/**
 * Новые первые этапы ежемесячных услуг: cp (Формирование КП),
 * contract_draft (Формирование договора), draft (Подписание договора).
 */
class m260503_000001_monthly_project_status_default_cp extends Migration
{
    public function safeUp()
    {
        $this->alterColumn('{{%monthly_project}}', 'status', $this->string(20)->notNull()->defaultValue('cp'));
    }

    public function safeDown()
    {
        $this->alterColumn('{{%monthly_project}}', 'status', $this->string(20)->notNull()->defaultValue('draft'));
    }
}
