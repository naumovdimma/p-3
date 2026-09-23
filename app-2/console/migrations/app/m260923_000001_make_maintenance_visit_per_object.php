<?php

use yii\db\Migration;
use yii\db\Query;

/**
 * A maintenance questionnaire is the accumulated maintenance passport of an
 * object, not a new monthly card. Merge any duplicate rows before enforcing
 * one record per object.
 */
class m260923_000001_make_maintenance_visit_per_object extends Migration
{
    public function safeUp()
    {
        $table = '{{%maintenance_visit}}';
        $rows = (new Query())
            ->from($table)
            ->orderBy(['object_id' => SORT_ASC, 'last_saved_at' => SORT_DESC, 'id' => SORT_DESC])
            ->all();

        $groups = [];
        foreach ($rows as $row) {
            $groups[(string) $row['object_id']][] = $row;
        }

        foreach ($groups as $group) {
            $keeper = array_shift($group);
            if (!$group) {
                continue;
            }

            $data = $this->decode($keeper['data']);
            $changedFields = $this->decode($keeper['last_changed_fields']);
            $changedFields = is_array($changedFields) ? $changedFields : [];

            foreach ($group as $duplicate) {
                $duplicateData = $this->decode($duplicate['data']);
                foreach ($duplicateData as $key => $value) {
                    if (!$this->hasValue($data[$key] ?? null) && $this->hasValue($value)) {
                        $data[$key] = $value;
                    }
                }

                $duplicateFields = $this->decode($duplicate['last_changed_fields']);
                if (is_array($duplicateFields)) {
                    $changedFields = array_values(array_unique(array_merge($changedFields, $duplicateFields)));
                }

                foreach (['monthly_project_id', 'engineer_employee_id', 'visit_date', 'last_saved_by_employee_id', 'last_saved_at'] as $field) {
                    if (!$this->hasValue($keeper[$field] ?? null) && $this->hasValue($duplicate[$field] ?? null)) {
                        $keeper[$field] = $duplicate[$field];
                    }
                }

                if (($keeper['status'] ?? 'draft') === 'draft' && ($duplicate['status'] ?? 'draft') !== 'draft') {
                    $keeper['status'] = $duplicate['status'];
                }
            }

            $this->update($table, [
                'data' => json_encode($data, JSON_UNESCAPED_UNICODE),
                'last_changed_fields' => json_encode($changedFields, JSON_UNESCAPED_UNICODE),
                'monthly_project_id' => $keeper['monthly_project_id'] ?? null,
                'engineer_employee_id' => $keeper['engineer_employee_id'] ?? null,
                'visit_date' => $keeper['visit_date'] ?? null,
                'status' => $keeper['status'] ?? 'draft',
                'last_saved_by_employee_id' => $keeper['last_saved_by_employee_id'] ?? null,
                'last_saved_at' => $keeper['last_saved_at'] ?? null,
            ], ['id' => $keeper['id']]);

            foreach ($group as $duplicate) {
                $this->delete($table, ['id' => $duplicate['id']]);
            }
        }

        $this->dropIndex('idx_maintenance_visit_object', $table);
        $this->createIndex('ux_maintenance_visit_object', $table, 'object_id', true);
    }

    public function safeDown()
    {
        $table = '{{%maintenance_visit}}';
        $this->dropIndex('ux_maintenance_visit_object', $table);
        $this->createIndex('idx_maintenance_visit_object', $table, 'object_id');
    }

    private function decode($value): array
    {
        if (is_array($value)) {
            return $value;
        }
        if (!is_string($value) || trim($value) === '') {
            return [];
        }
        $decoded = json_decode($value, true);
        return is_array($decoded) ? $decoded : [];
    }

    private function hasValue($value): bool
    {
        if ($value === null || $value === '') {
            return false;
        }
        return !is_array($value) || count($value) > 0;
    }
}
