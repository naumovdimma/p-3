<?php

use yii\db\Migration;

/**
 * Объединяет этапы «Настройка каналов» (setup) и «Начало производства» (first_month)
 * в один этап «Начало работ» (work_start) и добавляет ответственного инженера.
 */
class m260811_000001_merge_monthly_work_start_stage extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%monthly_project}}', 'engineer_id', $this->integer()->defaultValue(null));
        $this->addColumn('{{%monthly_project}}', 'engineer_name', $this->string(255)->defaultValue(null));

        $this->update('{{%monthly_project}}', ['status' => 'work_start'], ['status' => 'setup']);
        $this->update('{{%monthly_project}}', ['status' => 'work_start'], ['status' => 'first_month']);
    }

    public function safeDown()
    {
        $this->update('{{%monthly_project}}', ['status' => 'setup'], ['status' => 'work_start']);
        $this->dropColumn('{{%monthly_project}}', 'engineer_name');
        $this->dropColumn('{{%monthly_project}}', 'engineer_id');
    }
}
