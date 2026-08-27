<?php

namespace backend\models;

use yii\db\ActiveRecord;

class MonthlyServiceCycle extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%monthly_service_cycle}}';
    }

    public function rules(): array
    {
        return [
            [['monthly_project_id', 'period_year', 'period_month', 'billing_date'], 'required'],
            [['monthly_project_id', 'period_year', 'period_month'], 'integer'],
            ['amount', 'number'],
            ['billing_date', 'date', 'format' => 'php:Y-m-d'],
            [['docs_generated', 'paid', 'is_first'], 'boolean'],
            ['survey', 'safe'],
            ['extras', 'safe'],
            ['period_months', 'integer'],
            ['paid_at', 'safe'],
        ];
    }

    public function beforeSave($insert): bool
    {
        foreach (['survey', 'extras'] as $f) {
            if (!$this->hasAttribute($f)) {
                continue;
            }
            if (is_array($this->$f)) {
                $this->$f = json_encode($this->$f, JSON_UNESCAPED_UNICODE);
            }
        }
        return parent::beforeSave($insert);
    }

    public function afterFind(): void
    {
        parent::afterFind();
        foreach (['survey', 'extras'] as $f) {
            if (!$this->hasAttribute($f)) {
                continue;
            }
            if (is_string($this->$f) && $this->$f !== '') {
                $decoded = json_decode($this->$f, true);
                if (is_array($decoded)) {
                    $this->$f = $decoded;
                }
            }
        }
    }

    public function fields(): array
    {
        $f = parent::fields();
        $f['documents'] = function ($m) {
            return File::find()
                ->where(['entity_type' => 'monthly_cycle', 'entity_id' => (int) $m->id])
                ->orderBy(['created_at' => SORT_ASC])
                ->all();
        };
        return $f;
    }
}
