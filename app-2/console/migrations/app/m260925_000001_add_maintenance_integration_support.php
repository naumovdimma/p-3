<?php

use yii\db\Migration;

/**
 * Stores the external questionnaire's source timestamp/change markers and a
 * small idempotency receipt per submission. It does not add maintenance visits:
 * the existing one-current-record-per-object model remains unchanged.
 */
class m260925_000001_add_maintenance_integration_support extends Migration
{
    public function safeUp()
    {
        $visit = '{{%maintenance_visit}}';
        $this->addColumn($visit, 'source_updated_at', $this->timestamp()->defaultValue(null));
        $this->addColumn($visit, 'last_changed_files', $this->text()->notNull()->defaultValue('[]'));

        $receipt = '{{%maintenance_integration_receipt}}';
        $this->createTable($receipt, [
            'id' => $this->bigPrimaryKey(),
            'submission_id' => $this->string(128)->notNull(),
            'request_hash' => $this->string(64)->notNull(),
            'object_id' => $this->bigInteger()->notNull(),
            'response_json' => $this->text()->notNull(),
            'created_at' => $this->timestamp()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
        ]);
        $this->createIndex('ux_maintenance_integration_receipt_submission', $receipt, 'submission_id', true);
        $this->createIndex('idx_maintenance_integration_receipt_created_at', $receipt, 'created_at');
    }

    public function safeDown()
    {
        $receipt = '{{%maintenance_integration_receipt}}';
        $this->dropIndex('idx_maintenance_integration_receipt_created_at', $receipt);
        $this->dropIndex('ux_maintenance_integration_receipt_submission', $receipt);
        $this->dropTable($receipt);

        $visit = '{{%maintenance_visit}}';
        $this->dropColumn($visit, 'last_changed_files');
        $this->dropColumn($visit, 'source_updated_at');
    }
}
