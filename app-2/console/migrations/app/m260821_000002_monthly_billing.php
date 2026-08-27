<?php

use yii\db\Migration;

/**
 * Очередь B биллинга ТО:
 *  - tariff_history: история тарифа (JSON-массив {amount, effective_from, reason, comment, author, created_at})
 *  - billing_period: периодичность выставления (month / quarter / year)
 *  - cycle.extras: доп. работы за период (JSON-массив {id, description, amount, in_upd})
 *  - cycle.period_months: сколько месяцев покрывает цикл (1 / 3 / 12)
 */
class m260821_000002_monthly_billing extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%monthly_project}}', 'tariff_history', $this->text());
        $this->addColumn('{{%monthly_project}}', 'billing_period', $this->string(16)->notNull()->defaultValue('month'));
        $this->addColumn('{{%monthly_service_cycle}}', 'extras', $this->text());
        $this->addColumn('{{%monthly_service_cycle}}', 'period_months', $this->integer()->notNull()->defaultValue(1));
    }

    public function safeDown()
    {
        $this->dropColumn('{{%monthly_service_cycle}}', 'period_months');
        $this->dropColumn('{{%monthly_service_cycle}}', 'extras');
        $this->dropColumn('{{%monthly_project}}', 'billing_period');
        $this->dropColumn('{{%monthly_project}}', 'tariff_history');
    }
}
