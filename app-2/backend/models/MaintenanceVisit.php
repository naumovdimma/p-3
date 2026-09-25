<?php

namespace backend\models;

use yii\db\ActiveQuery;
use yii\db\ActiveRecord;

/** One incremental field visit/questionnaire for an object. */
class MaintenanceVisit extends ActiveRecord
{
    private const JSON_FIELDS = ['data', 'last_changed_fields', 'last_changed_files'];
    public const STATUSES = ['draft', 'in_progress', 'submitted', 'verified', 'rework'];

    public static function tableName(): string
    {
        return '{{%maintenance_visit}}';
    }

    public function rules(): array
    {
        return [
            [['object_id'], 'required'],
            [['object_id', 'monthly_project_id', 'engineer_employee_id', 'last_saved_by_employee_id'], 'integer'],
            ['visit_date', 'date', 'format' => 'php:Y-m-d'],
            ['status', 'in', 'range' => self::STATUSES],
            [['data', 'last_changed_fields', 'last_changed_files'], 'safe'],
        ];
    }

    public function beforeSave($insert): bool
    {
        foreach (self::JSON_FIELDS as $field) {
            if (is_array($this->$field)) {
                $this->$field = json_encode($this->$field, JSON_UNESCAPED_UNICODE);
            }
        }
        return parent::beforeSave($insert);
    }

    public function afterFind(): void
    {
        parent::afterFind();
        $this->decodeJsonFields();
    }

    public function afterSave($insert, $changedAttributes): void
    {
        parent::afterSave($insert, $changedAttributes);
        $this->decodeJsonFields();
    }

    private function decodeJsonFields(): void
    {
        foreach (self::JSON_FIELDS as $field) {
            if (is_string($this->$field) && $this->$field !== '') {
                $decoded = json_decode($this->$field, true);
                if (is_array($decoded)) {
                    $this->$field = $decoded;
                }
            }
        }
    }

    public function getObject(): ActiveQuery
    {
        return $this->hasOne(ObjectPassport::class, ['id' => 'object_id']);
    }

    public function getMonthlyProject(): ActiveQuery
    {
        return $this->hasOne(MonthlyProject::class, ['id' => 'monthly_project_id']);
    }

    public function getEngineer(): ActiveQuery
    {
        return $this->hasOne(Employee::class, ['id' => 'engineer_employee_id']);
    }

    public function getLastSavedByEmployee(): ActiveQuery
    {
        return $this->hasOne(Employee::class, ['id' => 'last_saved_by_employee_id']);
    }

    public function getFiles(): ActiveQuery
    {
        return $this->hasMany(File::class, ['entity_id' => 'id'])
            ->andOnCondition(['entity_type' => 'maintenance_visit']);
    }

    public function fields(): array
    {
        $fields = parent::fields();
        $fields['files'] = fn(self $model) => $model->files;
        $fields['last_saved_by_name'] = static fn(self $model): ?string => $model->lastSavedByEmployee?->name;
        return $fields;
    }
}
