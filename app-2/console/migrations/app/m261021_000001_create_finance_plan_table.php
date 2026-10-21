<?php

use yii\db\Migration;

class m261021_000001_create_finance_plan_table extends Migration
{
    public function safeUp(): void
    {
        $this->createTable('{{%finance_plan}}', [
            'id' => $this->primaryKey(),
            'direction' => $this->string(16)->notNull(),
            'counterparty' => $this->string(255)->notNull(),
            'purpose' => $this->text()->notNull(),
            'project_name' => $this->string(255)->notNull(),
            'contract_no' => $this->string(100)->defaultValue(null),
            'amount' => $this->decimal(14, 2)->notNull(),
            'planned_date' => $this->date()->notNull(),
            'status' => $this->string(20)->notNull()->defaultValue('planned'),
            'created_by' => $this->integer()->defaultValue(null),
            'updated_by' => $this->integer()->defaultValue(null),
            'created_at' => $this->timestamp()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
        ]);
        $this->createIndex('idx_finance_plan_date_status', '{{%finance_plan}}', ['planned_date', 'status']);
        $this->createIndex('idx_finance_plan_direction', '{{%finance_plan}}', 'direction');
        $this->addForeignKey('fk_finance_plan_created_by', '{{%finance_plan}}', 'created_by', '{{%user}}', 'id', 'SET NULL');
        $this->addForeignKey('fk_finance_plan_updated_by', '{{%finance_plan}}', 'updated_by', '{{%user}}', 'id', 'SET NULL');
    }

    public function safeDown(): void
    {
        $this->dropTable('{{%finance_plan}}');
    }
}
