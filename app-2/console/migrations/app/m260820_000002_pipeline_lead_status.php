<?php

use yii\db\Migration;

/**
 * Воронка статусов лида: заменяет грубый `in_progress` на этапы
 * Дозвон → Обследование назначено → Обследование проведено → КП выставлено.
 * Терминальные `new`, `converted`, `rejected` остаются без изменений.
 */
class m260820_000002_pipeline_lead_status extends Migration
{
    public function safeUp()
    {
        // Перенос существующих «в работе» лидов на первый активный этап воронки.
        $this->update('{{%lead}}', ['status' => 'called'], ['status' => 'in_progress']);
    }

    public function safeDown()
    {
        $this->update('{{%lead}}', ['status' => 'in_progress'], [
            'status' => ['called', 'survey_scheduled', 'survey_done', 'cp_issued'],
        ]);
    }
}
