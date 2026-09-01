<?php

use yii\db\Migration;

/** One-time cleanup for unfinished tasks left by older project transitions. */
class m260905_000001_cleanup_closed_project_tasks extends Migration
{
    public function safeUp()
    {
        $projectIds = (new \yii\db\Query())
            ->select('id')
            ->from('{{%project}}')
            ->where(['column' => ['completed', 'cancelled']])
            ->column($this->db);

        $deleted = 0;
        foreach ($projectIds as $projectId) {
            $deleted += (int) $this->delete(
                '{{%task}}',
                ['and', ['project_id' => (int) $projectId], ['<>', 'status', 'done']]
            );
        }

        echo sprintf(
            "Closed-project task cleanup: deleted %d unfinished tasks; preserved completed tasks.\n",
            $deleted
        );
    }

    public function safeDown()
    {
        echo "This data cleanup is irreversible; no rollback is available.\n";
    }
}
