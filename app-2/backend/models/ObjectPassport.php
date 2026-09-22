<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;

/**
 * Паспорт объекта (Object Passport) — мастер-запись физического объекта.
 */
class ObjectPassport extends ActiveRecord
{
    public const JSON_FIELDS = ['contacts_on_site', 'network_details', 'equipment_list', 'attachments'];

    public const STATUSES = ['lead_inspection', 'under_construction', 'active_service', 'archived'];
    public const VERIFICATION_STATUSES = ['ai_created', 'verified'];
    public const S112_STATUSES = ['not_started', 'tu_requested', 'pending_approval', 'passed', 'failed'];

    public static function tableName(): string
    {
        return '{{%object_passport}}';
    }

    public function rules(): array
    {
        return [
            [['address'], 'required'],
            ['address', 'string', 'max' => 500],
            ['client_id', 'integer'],
            ['client_name', 'string', 'max' => 255],
            ['client_inn', 'string', 'max' => 20],
            ['object_code', 'string', 'max' => 100],
            ['responsible_engineer_id', 'integer'],
            ['maintenance_periodicity', 'string', 'max' => 100],
            ['next_maintenance_date', 'date', 'format' => 'php:Y-m-d'],
            ['verification_status', 'in', 'range' => self::VERIFICATION_STATUSES],
            ['verification_source', 'string', 'max' => 32],
            ['verified_by_employee_id', 'integer'],
            ['verified_at', 'safe'],
            ['verification_note', 'string'],
            [['object_code', 'responsible_engineer_id', 'maintenance_periodicity', 'next_maintenance_date'], 'default', 'value' => null],
            ['status', 'in', 'range' => self::STATUSES],
            ['system_112_status', 'in', 'range' => self::S112_STATUSES],
            ['tu_number', 'string', 'max' => 100],
            [['tu_issued_date', 'tu_expiry_date'], 'date', 'format' => 'php:Y-m-d'],
            [['tu_issued_date', 'tu_expiry_date'], 'default', 'value' => null],
            ['tu_expiry_notified', 'boolean'],
            [['access_rules', 'notes'], 'string'],
            [['contacts_on_site', 'network_details', 'equipment_list', 'attachments'], 'safe'],
        ];
    }

    public function beforeSave($insert): bool
    {
        foreach (self::JSON_FIELDS as $f) {
            if (is_array($this->$f)) {
                $this->$f = json_encode($this->$f, JSON_UNESCAPED_UNICODE);
            }
        }
        return parent::beforeSave($insert);
    }

    public function afterFind(): void
    {
        parent::afterFind();
        foreach (self::JSON_FIELDS as $f) {
            if (is_string($this->$f) && $this->$f !== '') {
                $decoded = json_decode($this->$f, true);
                if (is_array($decoded)) {
                    $this->$f = $decoded;
                }
            }
        }
    }

    public function afterSave($insert, $changedAttributes): void
    {
        parent::afterSave($insert, $changedAttributes);
        // Держим атрибуты в «фронтовом» виде после сохранения.
        foreach (self::JSON_FIELDS as $f) {
            if (is_string($this->$f) && $this->$f !== '') {
                $decoded = json_decode($this->$f, true);
                if (is_array($decoded)) {
                    $this->$f = $decoded;
                }
            }
        }
    }

    public function getProjects(): ActiveQuery
    {
        return $this->hasMany(Project::class, ['object_id' => 'id']);
    }

    public function getMonthlyProjects(): ActiveQuery
    {
        return $this->hasMany(MonthlyProject::class, ['object_id' => 'id']);
    }

    public function getResponsibleEngineer(): ActiveQuery
    {
        return $this->hasOne(Employee::class, ['id' => 'responsible_engineer_id']);
    }

    public function getLeads(): ActiveQuery
    {
        return $this->hasMany(Lead::class, ['object_id' => 'id']);
    }

    public function getFiles(): ActiveQuery
    {
        return $this->hasMany(File::class, ['entity_id' => 'id'])
            ->andOnCondition(['entity_type' => 'object_passport']);
    }

    public function extraFields(): array
    {
        return ['projects', 'monthlyProjects', 'leads', 'files', 'responsibleEngineer'];
    }
}
