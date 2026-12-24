<?php

use yii\db\Migration;

/** Keep existing visit IDs and file references. Never split the old cumulative form by guesswork. */
class m261224_000003_maintenance_visit_history extends Migration
{
    public function safeUp()
    {
        $table = '{{%maintenance_visit}}';
        $this->addColumn($table, 'visit_uid', $this->string(128));
        $this->addColumn($table, 'legacy_merged', $this->boolean()->notNull()->defaultValue(false));
        $this->update($table, ['legacy_merged' => true]);
        $this->createIndex('idx_visit_object_date', $table, ['object_id', 'visit_date', 'id']);
        $this->createIndex('ux_visit_external_uid', $table, ['object_id', 'visit_uid'], true);
        $this->dropIndex('ux_maintenance_visit_object', $table);

        // Link only a single contract valid on the actual visit date. No text/address matching.
        $this->execute(<<<'SQL'
            UPDATE {{%maintenance_visit}} v SET monthly_project_id = match_id
            FROM (
                SELECT m.id, MIN(p.id) AS match_id
                FROM {{%maintenance_visit}} m
                JOIN {{%monthly_project}} p ON p.object_id = m.object_id OR EXISTS (
                    SELECT 1 FROM {{%monthly_address}} a
                    WHERE a.monthly_project_id = p.id AND a.object_id = m.object_id
                )
                WHERE m.monthly_project_id IS NULL AND m.visit_date IS NOT NULL
                  AND (p.contract_start_date IS NULL OR p.contract_start_date <= m.visit_date)
                  AND (p.contract_end_date IS NULL OR p.contract_end_date >= m.visit_date)
                  AND (p.termination_date IS NULL OR p.termination_date >= m.visit_date)
                  AND p.status NOT IN ('cp', 'draft', 'contract_draft')
                  AND p.is_channel_only IS NOT TRUE
                GROUP BY m.id HAVING COUNT(*) = 1
            ) matches WHERE v.id = matches.id
        SQL);
    }

    public function safeDown()
    {
        // Restoring one row per object would discard actual visits.
        return false;
    }
}
