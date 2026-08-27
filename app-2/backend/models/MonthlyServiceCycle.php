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
            ['paid_at', 'safe'],
        ];
    }

    public function beforeSave($insert): bool
    {
        if (is_array($this->survey)) {
            $this->survey = json_encode($this->survey, JSON_UNESCAPED_UNICODE);
        }
        return parent::beforeSave($insert);
    }

    public function afterFind(): void
    {
        parent::afterFind();
        if (is_string($this->survey) && $this->survey !== '') {
            $decoded = json_decode($this->survey, true);
            if (is_array($decoded)) {
                $this->survey = $decoded;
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
