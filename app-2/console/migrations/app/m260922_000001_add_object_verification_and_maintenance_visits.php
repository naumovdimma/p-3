<?php

use yii\db\Migration;

/**
 * Adds the verification state to the object master record and stores the
 * incremental maintenance questionnaire filled by field engineers.
 */
class m260922_000001_add_object_verification_and_maintenance_visits extends Migration
{
    public function safeUp()
    {
        $object = '{{%object_passport}}';

        $this->addColumn($object, 'verification_status', $this->string(32)->notNull()->defaultValue('ai_created'));
        $this->addColumn($object, 'verification_source', $this->string(32)->defaultValue('AI_IMPORT'));
        $this->addColumn($object, 'verified_by_employee_id', $this->bigInteger()->defaultValue(null));
        $this->addColumn($object, 'verified_at', $this->timestamp()->defaultValue(null));
        $this->addColumn($object, 'verification_note', $this->text()->defaultValue(null));
        $this->createIndex('idx_object_passport_verification_status', $object, 'verification_status');
        $this->addForeignKey(
            'fk_object_passport_verified_by_employee',
            $object,
            'verified_by_employee_id',
            '{{%employee}}',
            'id',
            'SET NULL'
        );

        $table = '{{%maintenance_visit}}';
        $this->createTable($table, [
            'id' => $this->bigPrimaryKey(),
            'object_id' => $this->bigInteger()->notNull(),
            'monthly_project_id' => $this->bigInteger()->defaultValue(null),
            'engineer_employee_id' => $this->bigInteger()->defaultValue(null),
            'visit_date' => $this->date()->defaultValue(null),
            'status' => $this->string(32)->notNull()->defaultValue('draft'),
            'data' => $this->text()->defaultValue(null),
            'last_changed_fields' => $this->text()->defaultValue(null),
            'last_saved_by_employee_id' => $this->bigInteger()->defaultValue(null),
            'last_saved_at' => $this->timestamp()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ]);
        $this->createIndex('idx_maintenance_visit_object', $table, 'object_id');
        $this->createIndex('idx_maintenance_visit_monthly', $table, 'monthly_project_id');
        $this->createIndex('idx_maintenance_visit_date', $table, 'visit_date');
        $this->createIndex('idx_maintenance_visit_status', $table, 'status');
        $this->addForeignKey('fk_maintenance_visit_object', $table, 'object_id', $object, 'id', 'CASCADE');
        $this->addForeignKey('fk_maintenance_visit_monthly', $table, 'monthly_project_id', '{{%monthly_project}}', 'id', 'SET NULL');
        $this->addForeignKey('fk_maintenance_visit_engineer', $table, 'engineer_employee_id', '{{%employee}}', 'id', 'SET NULL');
        $this->addForeignKey('fk_maintenance_visit_saved_by', $table, 'last_saved_by_employee_id', '{{%employee}}', 'id', 'SET NULL');
    }

    public function safeDown()
    {
        $table = '{{%maintenance_visit}}';
        $this->dropForeignKey('fk_maintenance_visit_saved_by', $table);
        $this->dropForeignKey('fk_maintenance_visit_engineer', $table);
        $this->dropForeignKey('fk_maintenance_visit_monthly', $table);
        $this->dropForeignKey('fk_maintenance_visit_object', $table);
        $this->dropTable($table);

        $object = '{{%object_passport}}';
        $this->dropForeignKey('fk_object_passport_verified_by_employee', $object);
        $this->dropIndex('idx_object_passport_verification_status', $object);
        $this->dropColumn($object, 'verification_note');
        $this->dropColumn($object, 'verified_at');
        $this->dropColumn($object, 'verified_by_employee_id');
        $this->dropColumn($object, 'verification_source');
        $this->dropColumn($object, 'verification_status');
    }
}
