<?php

use yii\db\Migration;

/**
 * Паспорт объекта — мастер-запись физического объекта (адреса).
 * Связывает лиды, проекты и ежемесячные услуги.
 */
class m260813_000001_create_object_passport_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%object_passport}}', [
            'id' => $this->primaryKey(),
            'address' => $this->string(500)->notNull(),
            'client_id' => $this->integer()->defaultValue(null),
            'client_name' => $this->string(255)->defaultValue(null),
            'client_inn' => $this->string(20)->defaultValue(null),
            'status' => $this->string(32)->notNull()->defaultValue('lead_inspection'),
            'contacts_on_site' => $this->text()->defaultValue(null),
            'access_rules' => $this->text()->defaultValue(null),

            // ── ТУ и Система-112 ──
            'tu_number' => $this->string(100)->defaultValue(null),
            'tu_issued_date' => $this->date()->defaultValue(null),
            'tu_expiry_date' => $this->date()->defaultValue(null),
            'system_112_status' => $this->string(32)->notNull()->defaultValue('not_started'),
            'tu_expiry_notified' => $this->boolean()->notNull()->defaultValue(false),

            // ── Сеть и связь / оборудование / файлы ──
            'network_details' => $this->text()->defaultValue(null),
            'equipment_list' => $this->text()->defaultValue(null),
            'attachments' => $this->text()->defaultValue(null),

            'notes' => $this->text()->defaultValue(null),
            'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->timestamp()->defaultExpression($this->db->driverName === 'mysql' ? 'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' : 'CURRENT_TIMESTAMP'),
        ], $tableOptions);

        $this->createIndex('idx_object_passport_status', '{{%object_passport}}', 'status');
        $this->createIndex('idx_object_passport_tu_expiry', '{{%object_passport}}', 'tu_expiry_date');

        // ── Связи с существующими сущностями ──
        $this->addColumn('{{%project}}', 'object_id', $this->integer()->defaultValue(null));
        $this->addColumn('{{%lead}}', 'object_id', $this->integer()->defaultValue(null));
        $this->addColumn('{{%monthly_project}}', 'object_id', $this->integer()->defaultValue(null));

        $this->createIndex('idx_project_object', '{{%project}}', 'object_id');
        $this->createIndex('idx_lead_object', '{{%lead}}', 'object_id');
        $this->createIndex('idx_monthly_project_object', '{{%monthly_project}}', 'object_id');

        $this->addForeignKey('fk_project_object', '{{%project}}', 'object_id', '{{%object_passport}}', 'id', 'SET NULL');
        $this->addForeignKey('fk_lead_object', '{{%lead}}', 'object_id', '{{%object_passport}}', 'id', 'SET NULL');
        $this->addForeignKey('fk_monthly_project_object', '{{%monthly_project}}', 'object_id', '{{%object_passport}}', 'id', 'SET NULL');
    }

    public function safeDown()
    {
        $this->dropForeignKey('fk_monthly_project_object', '{{%monthly_project}}');
        $this->dropForeignKey('fk_lead_object', '{{%lead}}');
        $this->dropForeignKey('fk_project_object', '{{%project}}');
        $this->dropColumn('{{%monthly_project}}', 'object_id');
        $this->dropColumn('{{%lead}}', 'object_id');
        $this->dropColumn('{{%project}}', 'object_id');
        $this->dropTable('{{%object_passport}}');
    }
}
