<?php

use yii\db\Migration;

/** Adds multi-select work directions and lead-scoped in-app activity history. */
class m260924_000001_add_lead_activities_and_work_directions extends Migration
{
    public function safeUp()
    {
        $lead = $this->db->quoteTableName('{{%lead}}');
        $activity = $this->db->quoteTableName('{{%lead_activity}}');
        $this->execute("ALTER TABLE {$lead} ADD COLUMN work_directions JSONB NOT NULL DEFAULT '[]'::jsonb");
        $this->execute(
            "UPDATE {$lead} SET work_directions = jsonb_build_array(work_direction) " .
            "WHERE work_direction IS NOT NULL AND BTRIM(work_direction) <> ''"
        );

        $this->execute("CREATE TABLE {$activity} (
            id BIGSERIAL PRIMARY KEY,
            lead_id BIGINT NOT NULL,
            activity_type VARCHAR(24) NOT NULL,
            scheduled_at TIMESTAMPTZ NOT NULL,
            comment TEXT NOT NULL,
            result TEXT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'planned',
            created_by_user_id BIGINT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT fk_lead_activity_lead FOREIGN KEY (lead_id) REFERENCES {$lead}(id) ON DELETE CASCADE,
            CONSTRAINT fk_lead_activity_user FOREIGN KEY (created_by_user_id) REFERENCES " . $this->db->quoteTableName('{{%user}}') . "(id) ON DELETE SET NULL,
            CONSTRAINT chk_lead_activity_status CHECK (status IN ('planned', 'completed', 'cancelled')),
            CONSTRAINT chk_lead_activity_type CHECK (activity_type IN ('call', 'meeting', 'email', 'video_call', 'other'))
        )");
        $this->createIndex('idx_lead_activity_lead_scheduled', '{{%lead_activity}}', ['lead_id', 'scheduled_at']);
        $this->createIndex('idx_lead_activity_scheduled', '{{%lead_activity}}', 'scheduled_at');
    }

    public function safeDown()
    {
        $this->dropTable('{{%lead_activity}}');
        $this->dropColumn('{{%lead}}', 'work_directions');
    }
}
