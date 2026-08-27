<?php

use yii\db\Migration;

/**
 * Жизненный цикл договора ТО: приостановка (за неоплату / по заявлению)
 * и досрочное расторжение. Плюс снимаем FK таймлайна с {{%project}},
 * чтобы вести историю событий и по ежемесячным договорам (id со смещением).
 */
class m260821_000001_monthly_lifecycle extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%monthly_project}}', 'lifecycle_state', $this->string(16)->notNull()->defaultValue('active'));
        $this->addColumn('{{%monthly_project}}', 'suspended_at', $this->timestamp()->defaultValue(null));
        $this->addColumn('{{%monthly_project}}', 'suspend_reason', $this->string(500)->defaultValue(null));
        $this->addColumn('{{%monthly_project}}', 'terminated_at', $this->timestamp()->defaultValue(null));
        $this->addColumn('{{%monthly_project}}', 'termination_date', $this->date()->defaultValue(null));
        $this->addColumn('{{%monthly_project}}', 'termination_reason', $this->string(500)->defaultValue(null));
        $this->createIndex('idx_monthly_project_lifecycle', '{{%monthly_project}}', 'lifecycle_state');

        try {
            $this->dropForeignKey('fk_timeline_project', '{{%project_timeline}}');
        } catch (\Throwable $e) {
            echo "fk_timeline_project already absent\n";
        }
    }

    public function safeDown()
    {
        $this->dropIndex('idx_monthly_project_lifecycle', '{{%monthly_project}}');
        foreach ([
            'termination_reason', 'termination_date', 'terminated_at',
            'suspend_reason', 'suspended_at', 'lifecycle_state',
        ] as $col) {
            $this->dropColumn('{{%monthly_project}}', $col);
        }
    }
}
