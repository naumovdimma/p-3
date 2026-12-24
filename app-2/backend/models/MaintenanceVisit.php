<?php

namespace backend\models;

use yii\db\ActiveQuery;
use yii\db\ActiveRecord;

/** One visit. An object can have several visits even on the same day. */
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
        if ($insert || $this->isAttributeChanged('monthly_project_id') || $this->isAttributeChanged('visit_date')) {
            $contracts = MonthlyProject::find()->where(['or',
                ['object_id' => $this->object_id],
                ['id' => MonthlyAddress::find()->select('monthly_project_id')->where(['object_id' => $this->object_id])],
            ]);
            if ($this->monthly_project_id) {
                if (!$contracts->andWhere(['id' => $this->monthly_project_id])->exists()) {
                    $this->addError('monthly_project_id', 'Этот объект не привязан к договору');
                    return false;
                }
            } elseif ($this->visit_date) {
                foreach (['contract_start_date' => '<=', 'contract_end_date' => '>=', 'termination_date' => '>='] as $field => $op) {
                    $contracts->andWhere(['or', [$field => null], [$op, $field, $this->visit_date]]);
                }
                $ids = $contracts->andWhere(['not in', 'status', ['cp', 'draft', 'contract_draft']])
                    ->andWhere(['or', ['is_channel_only' => false], ['is_channel_only' => null]])
                    ->select('id')->limit(2)->column();
                $this->monthly_project_id = count($ids) === 1 ? $ids[0] : null;
            }
        }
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
        $fields['object_address'] = static fn(self $model): ?string => $model->object?->address;
        $fields['engineer_name'] = static fn(self $model): ?string => $model->engineer?->name;
        $fields['files'] = fn(self $model) => $model->files;
        $fields['last_saved_by_name'] = static fn(self $model): ?string => $model->lastSavedByEmployee?->name;
        return $fields;
    }
}
