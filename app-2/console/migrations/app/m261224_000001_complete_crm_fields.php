<?php

use yii\db\Migration;

/** Some existing installations already have these columns. Preserve their data. */
class m261224_000001_complete_crm_fields extends Migration
{
    public function safeUp()
    {
        $columns = [
            'employee' => [
                'is_active' => $this->boolean()->notNull()->defaultValue(true),
                'job_functions' => $this->json(),
            ],
            'lead' => ['phones' => $this->json(), 'emails' => $this->json()],
            'project' => ['project_folder_url' => $this->string(1000)],
        ];
        foreach ($columns as $table => $fields) {
            $name = '{{%' . $table . '}}';
            $schema = $this->db->getTableSchema($name, true);
            foreach ($fields as $field => $type) {
                if ($schema->getColumn($field) !== null) {
                    continue;
                }
                $this->addColumn($name, $field, $type);
                if ($table === 'lead') {
                    // Retain existing scalar contacts on the next edit of an old lead.
                    $source = $field === 'phones' ? 'phone' : 'email';
                    $array = $this->db->driverName === 'pgsql' ? 'jsonb_build_array' : 'JSON_ARRAY';
                    $this->execute("UPDATE {{%lead}} SET [[$field]] = $array([[$source]]) WHERE [[$source]] IS NOT NULL AND [[$source]] <> ''");
                }
            }
        }
    }

    public function safeDown()
    {
        // A rollback cannot distinguish pre-existing columns from newly added ones.
        return false;
    }
}
