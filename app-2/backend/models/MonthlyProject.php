<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;

class MonthlyProject extends ActiveRecord
{
    private const JSON_FIELDS = ['services', 'primary_survey', 'questionnaire_data', 'sites', 'cp', 'tariff_history'];

    public static function tableName(): string
    {
        return '{{%monthly_project}}';
    }

    public function rules(): array
    {
        return [
            [['title'], 'required'],
            ['request_number', 'string', 'max' => 32],
            ['title', 'string', 'max' => 255],
            ['client_name', 'string', 'max' => 255],
            ['client_inn', 'string', 'max' => 20],
            ['client_bik', 'string', 'max' => 20],
            ['client_account', 'string', 'max' => 30],
            ['client_email', 'string', 'max' => 255],
            ['client_phone', 'string', 'max' => 50],
            [['parent_project_id', 'billing_day', 'payment_deadline_days', 'engineer_id', 'object_id'], 'integer'],
            ['engineer_name', 'string', 'max' => 255],
            [['is_channel_only', 'no_channels_provided', 'force_majeure', 'renewal_notified'], 'boolean'],
            ['monthly_amount', 'number'],
            [['contract_start_date', 'contract_end_date'], 'date', 'format' => 'php:Y-m-d'],
            ['payment_status', 'in', 'range' => ['paid', 'unpaid', 'overdue']],
            ['status', 'in', 'range' => ['cp', 'contract_draft', 'draft', 'work_start', 'setup', 'first_month', 'recurring', 'payment', 'completed']],
            [['services', 'primary_survey', 'questionnaire_data', 'sites', 'cp', 'tariff_history'], 'safe'],
            ['billing_period', 'in', 'range' => ['month', 'quarter', 'year']],
            ['notes', 'string'],
            ['lifecycle_state', 'in', 'range' => ['active', 'suspended', 'terminated']],
            [['suspend_reason', 'termination_reason'], 'string', 'max' => 500],
            ['termination_date', 'date', 'format' => 'php:Y-m-d'],
            [['suspended_at', 'terminated_at'], 'safe'],
        ];
    }

    public function beforeSave($insert): bool
    {
        $this->deriveServicesFromQuestionnaire();
        foreach (self::JSON_FIELDS as $f) {
            if (!$this->hasAttribute($f)) {
                continue;
            }
            if (is_array($this->$f)) {
                $this->$f = json_encode($this->$f, JSON_UNESCAPED_UNICODE);
            }
        }
        if ($insert && empty($this->request_number)) {
            $this->request_number = self::nextRequestNumber();
        }
        return parent::beforeSave($insert);
    }

    /**
     * Услуги больше не выбираются вручную — выводим их из блоков ТО в анкете
     * (sites_data[].to_apu / to_rspi), чтобы следующие этапы получали корректный набор.
     */
    private function deriveServicesFromQuestionnaire(): void
    {
        $q = $this->questionnaire_data;
        if (is_string($q) && $q !== '') {
            $q = json_decode($q, true);
        }
        if (!is_array($q) || empty($q['sites_data']) || !is_array($q['sites_data'])) {
            return;
        }

        $services = $this->services;
        if (is_string($services) && $services !== '') {
            $services = json_decode($services, true);
        }
        if (!is_array($services)) {
            $services = [];
        }

        $apu = false;
        $rspi = false;
        foreach ($q['sites_data'] as $sd) {
            if (!is_array($sd)) {
                continue;
            }
            foreach (['to_apu' => &$apu, 'to_rspi' => &$rspi] as $key => &$flag) {
                $block = $sd[$key] ?? null;
                if (is_array($block) && (!empty($block['equipment']) || !empty($block['works']))) {
                    $flag = true;
                }
            }
            unset($flag);
        }

        $services['apu'] = $apu;
        $services['rspi'] = $rspi;
        $services['fire'] = (bool) ($services['fire'] ?? false);
        $services['channels'] = !$this->no_channels_provided;
        $this->services = $services;
    }


    public function afterFind(): void
    {
        parent::afterFind();
        foreach (self::JSON_FIELDS as $f) {
            if (!$this->hasAttribute($f)) {
                continue;
            }
            if (is_string($this->$f) && $this->$f !== '') {
                $d = json_decode($this->$f, true);
                if (is_array($d)) {
                    $this->$f = $d;
                }
            }
        }
    }

    public static function nextRequestNumber(): string
    {
        $year = date('Y');
        $prefix = "ТО-{$year}-";
        // Берём максимальный существующий номер, а не количество записей —
        // иначе после удалений номер дублируется и вставка падает.
        $numbers = self::find()
            ->select('request_number')
            ->where(['like', 'request_number', $prefix . '%', false])
            ->column();
        $max = 0;
        foreach ($numbers as $n) {
            $suffix = (int) substr((string) $n, strlen($prefix));
            if ($suffix > $max) {
                $max = $suffix;
            }
        }
        $existing = array_flip($numbers);
        do {
            $max++;
            $candidate = $prefix . str_pad((string) $max, 4, '0', STR_PAD_LEFT);
        } while (isset($existing[$candidate]));
        return $candidate;
    }

    /** Сколько месяцев покрывает один цикл выставления. */
    public function periodMonths(): int
    {
        return match ((string) $this->billing_period) {
            'quarter' => 3,
            'year' => 12,
            default => 1,
        };
    }

    /**
     * Тариф, действовавший на указанную дату (Y-m-d).
     * Берём последнюю запись истории с effective_from <= даты, иначе monthly_amount.
     */
    public function tariffAt(string $date): float
    {
        $history = $this->hasAttribute('tariff_history') ? $this->tariff_history : null;
        if (is_string($history) && $history !== '') {
            $history = json_decode($history, true);
        }
        if (!is_array($history) || $history === []) {
            return (float) $this->monthly_amount;
        }
        $rows = array_filter($history, fn($r) => is_array($r) && !empty($r['effective_from']) && $r['effective_from'] <= $date);
        if ($rows === []) {
            // Дата раньше первой записи — берём самую раннюю ставку.
            usort($history, fn($a, $b) => strcmp((string) ($a['effective_from'] ?? ''), (string) ($b['effective_from'] ?? '')));
            return (float) ($history[0]['amount'] ?? $this->monthly_amount);
        }
        usort($rows, fn($a, $b) => strcmp((string) $a['effective_from'], (string) $b['effective_from']));
        return (float) (end($rows)['amount'] ?? $this->monthly_amount);
    }

    public function getAddresses(): ActiveQuery
    {
        return $this->hasMany(MonthlyAddress::class, ['monthly_project_id' => 'id'])
            ->orderBy(['sort_order' => SORT_ASC, 'id' => SORT_ASC]);
    }

    public function getCycles(): ActiveQuery
    {
        return $this->hasMany(MonthlyServiceCycle::class, ['monthly_project_id' => 'id'])
            ->orderBy(['period_year' => SORT_ASC, 'period_month' => SORT_ASC]);
    }

    public function fields(): array
    {
        $f = parent::fields();
        // Always include addresses/cycles/documents to keep frontend simple.
        $f['addresses'] = function ($m) {
            return $m->addresses;
        };
        $f['cycles'] = function ($m) {
            return array_map(fn($c) => $c->toArray([], ['documents']), $m->cycles);
        };
        $f['documents'] = function ($m) {
            $projectDocs = File::find()
                ->where(['entity_type' => 'monthly_project', 'entity_id' => (int) $m->id])
                ->orderBy(['created_at' => SORT_ASC])
                ->all();
            $cycleDocs = File::find()
                ->where(['entity_type' => 'monthly_cycle'])
                ->andWhere(['in', 'entity_id', array_map(fn($c) => (int) $c->id, $m->cycles)])
                ->orderBy(['created_at' => SORT_ASC])
                ->all();
            return array_merge(
                array_map(fn($d) => $d->toArray(), $projectDocs),
                array_map(fn($d) => $d->toArray(), $cycleDocs)
            );
        };
        return $f;
    }
}
