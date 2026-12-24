<?php

use yii\db\Migration;

/** Match the original MySQL ON UPDATE behavior for PostgreSQL installations. */
class m261224_000002_update_crm_timestamps extends Migration
{
    private const TABLES = [
        'employee', 'lead', 'project', 'project_stage_data', 'task', 'questionnaire',
        'task_pattern', 'task_status_override', 'chat_conversation', 'monthly_project',
        'monthly_service_cycle', 'object_passport',
    ];

    public function safeUp()
    {
        if ($this->db->driverName !== 'pgsql') {
            return;
        }
        $this->execute(<<<'SQL'
CREATE FUNCTION p3_set_crm_updated_at() RETURNS trigger AS $$
BEGIN
    IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at
        AND to_jsonb(NEW) IS DISTINCT FROM to_jsonb(OLD) THEN
        NEW.updated_at := statement_timestamp();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql
SQL);
        foreach (self::TABLES as $table) {
            $name = '{{%' . $table . '}}';
            $this->execute("CREATE TRIGGER p3_crm_updated_at BEFORE UPDATE ON $name
                FOR EACH ROW EXECUTE FUNCTION p3_set_crm_updated_at()");
        }
    }

    public function safeDown()
    {
        if ($this->db->driverName !== 'pgsql') {
            return;
        }
        foreach (self::TABLES as $table) {
            $name = '{{%' . $table . '}}';
            $this->execute("DROP TRIGGER p3_crm_updated_at ON $name");
        }
        $this->execute('DROP FUNCTION p3_set_crm_updated_at()');
    }
}
