<?php

namespace backend\models;

use yii\db\ActiveRecord;

/**
 * @property int $id
 * @property int $user_id
 * @property string $type
 * @property string $title
 * @property string|null $body
 * @property string|null $link
 * @property string|null $entity_type
 * @property int|null $entity_id
 * @property bool $is_read
 * @property string $created_at
 */
class Notification extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%notification}}';
    }

    public function rules(): array
    {
        return [
            [['user_id', 'type', 'title'], 'required'],
            [['user_id', 'entity_id'], 'integer'],
            [['type', 'entity_type'], 'string', 'max' => 50],
            [['title', 'link'], 'string', 'max' => 500],
            ['body', 'string'],
            ['is_read', 'boolean'],
        ];
    }

    public function fields(): array
    {
        return [
            'id',
            'user_id',
            'type',
            'title',
            'body',
            'link',
            'entity_type',
            'entity_id',
            'is_read' => fn($m) => (bool) $m->is_read,
            'created_at' => function ($m) {
                if (!$m->created_at) return null;
                // Treat DB timestamp as UTC and emit ISO-8601 with Z so the client parses it correctly regardless of its timezone.
                try {
                    $dt = new \DateTime($m->created_at, new \DateTimeZone('UTC'));
                    return $dt->format('Y-m-d\TH:i:s\Z');
                } catch (\Throwable $e) {
                    return $m->created_at;
                }
            },
        ];
    }

    /**
     * Helper to create a notification, ignoring failures silently.
     */
    public static function push(int $userId, string $type, string $title, array $extra = []): ?self
    {
        $n = new self();
        $n->user_id = $userId;
        $n->type = $type;
        $n->title = $title;
        $n->body = $extra['body'] ?? null;
        $n->link = $extra['link'] ?? null;
        $n->entity_type = $extra['entity_type'] ?? null;
        $n->entity_id = $extra['entity_id'] ?? null;
        if (!$n->save()) {
            \Yii::warning('Failed to save notification: ' . json_encode($n->getFirstErrors()), __METHOD__);
            return null;
        }
        return $n;
    }

    /**
     * Push once per (user, type, entity) within $withinHours — prevents the
     * scheduler from spamming the same risk every run.
     */
    public static function pushOnce(int $userId, string $type, string $title, array $extra = [], int $withinHours = 24): ?self
    {
        $entityType = $extra['entity_type'] ?? null;
        $entityId = $extra['entity_id'] ?? null;
        $since = (new \DateTimeImmutable('now'))->modify("-{$withinHours} hours")->format('Y-m-d H:i:s');

        $exists = self::find()
            ->where(['user_id' => $userId, 'type' => $type])
            ->andFilterWhere(['entity_type' => $entityType])
            ->andFilterWhere(['entity_id' => $entityId])
            ->andWhere(['>=', 'created_at', $since])
            ->exists();

        if ($exists) {
            return null;
        }
        return self::push($userId, $type, $title, $extra);
    }

    /**
     * Fan-out to every employee whose primary_role is in $roles (deduped),
     * using pushOnce semantics.
     */
    public static function pushToRoles(array $roles, string $type, string $title, array $extra = [], int $withinHours = 24): int
    {
        if (empty($roles)) {
            return 0;
        }
        $sent = 0;
        try {
            $employees = Employee::find()
                ->where(['primary_role' => $roles])
                ->andWhere(['not', ['user_id' => null]])
                ->all();
            $seen = [];
            foreach ($employees as $emp) {
                $uid = (int) $emp->user_id;
                if ($uid <= 0 || isset($seen[$uid])) {
                    continue;
                }
                $seen[$uid] = true;
                if (self::pushOnce($uid, $type, $title, $extra, $withinHours)) {
                    $sent++;
                }
            }
        } catch (\Throwable $e) {
            \Yii::warning('pushToRoles failed: ' . $e->getMessage(), __METHOD__);
        }
        return $sent;
    }
}
