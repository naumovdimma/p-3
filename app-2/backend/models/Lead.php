<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\JsonExpression;

class Lead extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%lead}}';
    }

    public function rules(): array
    {
        return [
            [['name'], 'required'],
            ['name', 'string', 'max' => 255],
            ['inn', 'string', 'max' => 20],
            ['bik', 'match', 'pattern' => '/^\d{9}$/', 'when' => static fn($model) => $model->bik !== null && $model->bik !== ''],
            ['bik', 'string', 'max' => 9],
            ['account', 'match', 'pattern' => '/^\d{20}$/', 'when' => static fn($model) => $model->account !== null && $model->account !== ''],
            ['account', 'string', 'max' => 20],
            ['phone', 'string', 'max' => 50],
            ['email', 'string', 'max' => 255],
            ['address', 'string'],
            ['source', 'string', 'max' => 50],
            ['channel', 'string', 'max' => 50],
            ['status', 'string', 'max' => 50],
            ['status', 'in', 'range' => ['new', 'called', 'survey_scheduled', 'survey_done', 'cp_issued', 'converted', 'rejected']],
            ['comment', 'string'],
            ['is_agent', 'boolean'],
            ['agent_user_id', 'integer'],
            [['project_id', 'object_id'], 'integer'],
            ['work_direction', 'string', 'max' => 50],
            ['work_directions', 'validateWorkDirections'],
            ['budget_amount', 'number'],
            ['target_deadline', 'date', 'format' => 'php:Y-m-d'],
            ['target_deadline', 'default', 'value' => null],
            ['needs_survey', 'boolean'],
            ['qualification', 'in', 'range' => ['not_qualified', 'qualified', 'unqualified']],
            ['qualification_note', 'string'],
            [['phones', 'emails'], 'validateContactValues'],

        ];
    }

    public function fields(): array
    {
        $fields = parent::fields();
        $fields['work_directions'] = static function ($model): array {
            $value = $model->work_directions;
            if (is_array($value)) {
                return $value;
            }
            $decoded = json_decode((string) $value, true);
            return is_array($decoded) ? $decoded : [];
        };
        // Expose generated request number based on auto-increment id (starts from 1).
        $fields['request_number'] = function ($model) {
            return 'LD-' . str_pad((string)$model->id, 4, '0', STR_PAD_LEFT);
        };
        // A contact person may have several phones/emails; the scalar
        // phone/email columns stay as the primary value for older clients.
        $fields['phones'] = static fn($model): array => self::contactList($model->phones);
        $fields['email'] = static fn($model): ?string => self::normalizeEmailValue($model->email) ?: null;
        $fields['emails'] = static fn($model): array => array_values(array_filter(array_map(
            [self::class, 'normalizeEmailValue'],
            self::contactList($model->emails)
        )));
        return $fields;
    }

    /**
     * Извлекает чистый адрес из старых импортированных значений вида
     * `"адрес" <адрес>`; иначе такой email блокирует сохранение карточки.
     */
    private static function normalizeEmailValue($value): string
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return '';
        }
        if (preg_match('/<([^<>]+)>/', $trimmed, $matches)) {
            $trimmed = trim($matches[1]);
        }
        $trimmed = trim($trimmed, " \t\n\r\0\x0B\"'");
        if (preg_match('/\s/', $trimmed)) {
            foreach (preg_split('/\s+/', $trimmed) as $part) {
                $part = trim($part, " \t\n\r\0\x0B\"'");
                if (filter_var($part, FILTER_VALIDATE_EMAIL)) {
                    $trimmed = $part;
                    break;
                }
            }
        }
        return $trimmed;
    }

    /**
     * Accepts a JSON string (from the DB) or an array (from the client) and
     * returns a trimmed, unique, non-empty list of contact values.
     */
    private static function contactList($value): array
    {
        if ($value instanceof JsonExpression) {
            $value = $value->getValue();
        }
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            $value = is_array($decoded) ? $decoded : ($value === '' ? [] : [$value]);
        }
        if (!is_array($value)) {
            return [];
        }
        $out = [];
        foreach ($value as $item) {
            if (!is_string($item)) {
                continue;
            }
            $trimmed = trim($item);
            if ($trimmed !== '' && !in_array($trimmed, $out, true)) {
                $out[] = $trimmed;
            }
        }
        return $out;
    }

    public function validateContactValues(string $attribute): void
    {
        $value = $this->$attribute;
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            $value = is_array($decoded) ? $decoded : ($value === '' ? [] : [$value]);
        }
        if (!is_array($value)) {
            $this->addError($attribute, 'Некорректный список контактных данных.');
            return;
        }
        if (count($value) > 10) {
            $this->addError($attribute, 'Можно указать не более 10 значений.');
            return;
        }
        foreach ($value as $item) {
            if (!is_string($item)) {
                $this->addError($attribute, 'Контактные данные должны быть строками.');
                return;
            }
        }
        if ($attribute === 'emails') {
            foreach ($value as $item) {
                $trimmed = self::normalizeEmailValue($item);
                if ($trimmed !== '' && !filter_var($trimmed, FILTER_VALIDATE_EMAIL)) {
                    $this->addError($attribute, 'Указан некорректный email: ' . $trimmed);
                    return;
                }
            }
        }
    }

    public function validateWorkDirections(string $attribute): void
    {
        $value = $this->$attribute;
        if (is_string($value)) {
            $value = json_decode($value, true);
        }
        if (!is_array($value)) {
            $this->addError($attribute, 'Выберите одно или несколько направлений работ.');
            return;
        }
        $allowed = ['oso_rso', 'sps', 'soue', 'rspi', 'channels', 'maintenance', 'other'];
        foreach ($value as $item) {
            if (!is_string($item) || !in_array($item, $allowed, true)) {
                $this->addError($attribute, 'Указано неизвестное направление работ.');
                return;
            }
        }
    }

    public function beforeValidate(): bool
    {
        if ($this->work_directions === null || $this->work_directions === '') {
            $this->work_directions = [];
        }
        return parent::beforeValidate();
    }

    public function beforeSave($insert): bool
    {
        if ($this->isAttributeChanged('work_direction') && !$this->isAttributeChanged('work_directions')) {
            $this->work_directions = $this->work_direction ? [$this->work_direction] : [];
        }
        if (is_array($this->work_directions)) {
            $directions = array_values(array_unique($this->work_directions));
            $this->work_direction = $directions[0] ?? null;
            // jsonb-колонка должна получить настоящий JSON-массив, а не
            // строку с JSON внутри: без явного приведения PostgreSQL
            // сохраняет текстовый параметр как json-строку.
            $this->work_directions = new JsonExpression($directions);
        }

        $phones = self::contactList($this->phones);
        if (!$this->isAttributeChanged('phones') && $this->isAttributeChanged('phone')) {
            $phones = self::contactList($this->phone);
        }
        $emails = array_values(array_filter(array_map(
            [self::class, 'normalizeEmailValue'],
            self::contactList($this->emails)
        )));
        if (!$this->isAttributeChanged('emails') && $this->isAttributeChanged('email')) {
            $emails = array_values(array_filter(array_map(
                [self::class, 'normalizeEmailValue'],
                self::contactList($this->email)
            )));
        }
        $this->phone = $phones[0] ?? null;
        $this->email = $emails[0] ?? null;
        $this->phones = new JsonExpression($phones);
        $this->emails = new JsonExpression($emails);

        return parent::beforeSave($insert);
    }

    /**
     * После записи возвращает атрибутам обычное представление, чтобы
     * ответы API и повторное чтение модели не зависели от объекта выражения.
     */
    public function afterSave($insert, $changedAttributes)
    {
        foreach (['work_directions', 'phones', 'emails'] as $attribute) {
            $value = $this->$attribute;
            if ($value instanceof JsonExpression) {
                $this->$attribute = json_encode($value->getValue(), JSON_UNESCAPED_UNICODE);
            }
        }
        parent::afterSave($insert, $changedAttributes);
    }
}
