<?php

use yii\db\Migration;

/**
 * Квалификация лида (процесс «Обработка лида»):
 * направление работ, бюджет, желаемый срок, необходимость обследования.
 */
class m260818_000001_add_qualification_to_lead extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%lead}}', 'work_direction', $this->string(50)->defaultValue(null));
        $this->addColumn('{{%lead}}', 'budget_amount', $this->decimal(14, 2)->defaultValue(null));
        $this->addColumn('{{%lead}}', 'target_deadline', $this->date()->defaultValue(null));
        $this->addColumn('{{%lead}}', 'needs_survey', $this->boolean()->notNull()->defaultValue(false));
        $this->addColumn('{{%lead}}', 'qualification', $this->string(32)->notNull()->defaultValue('not_qualified'));
        $this->addColumn('{{%lead}}', 'qualification_note', $this->text()->defaultValue(null));

        $this->createIndex('idx_lead_qualification', '{{%lead}}', 'qualification');
    }

    public function safeDown()
    {
        $this->dropIndex('idx_lead_qualification', '{{%lead}}');
        $this->dropColumn('{{%lead}}', 'qualification_note');
        $this->dropColumn('{{%lead}}', 'qualification');
        $this->dropColumn('{{%lead}}', 'needs_survey');
        $this->dropColumn('{{%lead}}', 'target_deadline');
        $this->dropColumn('{{%lead}}', 'budget_amount');
        $this->dropColumn('{{%lead}}', 'work_direction');
    }
}
