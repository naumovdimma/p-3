<?php

use yii\db\Migration;

class m260501_000001_create_monthly_project_tables extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        // ─── monthly_project ─────────────────────────────────────────────
        $this->createTable('{{%monthly_project}}', [
            'id' => $this->primaryKey(),
            'request_number' => $this->string(32)->notNull(),
            'parent_project_id' => $this->integer()->defaultValue(null),
            'title' => $this->string(255)->notNull(),
            'client_name' => $this->string(255)->notNull()->defaultValue(''),
            'client_inn' => $this->string(20)->defaultValue(null),
            'client_bik' => $this->string(20)->defaultValue(null),
            'client_account' => $this->string(30)->defaultValue(null),
            'client_email' => $this->string(255)->defaultValue(null),
            'client_phone' => $this->string(50)->defaultValue(null),
            'services' => $this->text()->defaultValue(null),
            'is_channel_only' => $this->boolean()->notNull()->defaultValue(false),
            'no_channels_provided' => $this->boolean()->notNull()->defaultValue(false),
            'contract_start_date' => $this->date()->defaultValue(null),
            'contract_end_date' => $this->date()->defaultValue(null),
            'billing_day' => $this->tinyInteger()->notNull()->defaultValue(30),
            'monthly_amount' => $this->decimal(12, 2)->notNull()->defaultValue(0),
            'payment_deadline_days' => $this->smallInteger()->notNull()->defaultValue(10),
            'payment_status' => $this->string(16)->notNull()->defaultValue('unpaid'),
            'status' => $this->string(20)->notNull()->defaultValue('draft'),
            'force_majeure' => $this->boolean()->notNull()->defaultValue(false),
            'renewal_notified' => $this->boolean()->notNull()->defaultValue(false),
            'primary_survey' => $this->text()->defaultValue(null),
            'questionnaire_data' => $this->text()->defaultValue(null),
            'sites' => $this->text()->defaultValue(null),
            'cp' => $this->text()->defaultValue(null),
            'notes' => $this->text()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->createIndex('idx_monthly_project_request', '{{%monthly_project}}', 'request_number', true);
        $this->createIndex('idx_monthly_project_status', '{{%monthly_project}}', 'status');

        // ─── monthly_address ─────────────────────────────────────────────
        $this->createTable('{{%monthly_address}}', [
            'id' => $this->primaryKey(),
            'monthly_project_id' => $this->integer()->notNull(),
            'address' => $this->string(500)->notNull()->defaultValue(''),
            'object_type' => $this->string(100)->defaultValue(null),
            'sort_order' => $this->integer()->notNull()->defaultValue(0),
        ], $tableOptions);

        $this->createIndex('idx_monthly_address_project', '{{%monthly_address}}', 'monthly_project_id');
        $this->addForeignKey(
            'fk_monthly_address_project',
            '{{%monthly_address}}',
            'monthly_project_id',
            '{{%monthly_project}}',
            'id',
            'CASCADE'
        );

        // ─── monthly_service_cycle ───────────────────────────────────────
        $this->createTable('{{%monthly_service_cycle}}', [
            'id' => $this->primaryKey(),
            'monthly_project_id' => $this->integer()->notNull(),
            'period_year' => $this->integer()->notNull(),
            'period_month' => $this->tinyInteger()->notNull(),
            'billing_date' => $this->date()->notNull(),
            'amount' => $this->decimal(12, 2)->notNull()->defaultValue(0),
            'docs_generated' => $this->boolean()->notNull()->defaultValue(false),
            'paid' => $this->boolean()->notNull()->defaultValue(false),
            'paid_at' => $this->timestamp()->defaultValue(null),
            'is_first' => $this->boolean()->notNull()->defaultValue(false),
            'survey' => $this->text()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->createIndex(
            'idx_monthly_cycle_unique',
            '{{%monthly_service_cycle}}',
            ['monthly_project_id', 'period_year', 'period_month'],
            true
        );
        $this->addForeignKey(
            'fk_monthly_cycle_project',
            '{{%monthly_service_cycle}}',
            'monthly_project_id',
            '{{%monthly_project}}',
            'id',
            'CASCADE'
        );
    }

    public function safeDown()
    {
        $this->dropTable('{{%monthly_service_cycle}}');
        $this->dropTable('{{%monthly_address}}');
        $this->dropTable('{{%monthly_project}}');
    }
}
