<?php

use yii\db\Migration;

/**
 * Adds the `tech_director` role to the role reference table.
 *
 * Frontend already uses `tech_director` (Технический директор) as a fully
 * functional role: kanban access, task board, installer assignment in the
 * sales-quiz stage, etc. This migration brings the backend role catalog
 * in line with the frontend.
 */
class m260422_000001_add_tech_director_role extends Migration
{
    public function safeUp()
    {
        // Idempotent insert — skip if already present.
        $exists = (new \yii\db\Query())
            ->from('{{%role}}')
            ->where(['code' => 'tech_director'])
            ->exists($this->db);

        if (!$exists) {
            $this->insert('{{%role}}', [
                'code' => 'tech_director',
                'title' => 'Технический директор',
            ]);
        }
    }

    public function safeDown()
    {
        $this->delete('{{%role}}', ['code' => 'tech_director']);
    }
}
