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
}
