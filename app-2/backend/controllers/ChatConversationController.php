<?php

namespace backend\controllers;

use backend\models\ChatConversation;
use backend\models\ChatParticipant;
use backend\models\ChatMessage;
use backend\models\Employee;
use backend\models\User;
use Yii;
use yii\db\Expression;
use yii\web\BadRequestHttpException;
use yii\web\ForbiddenHttpException;
use yii\web\NotFoundHttpException;

class ChatConversationController extends BaseApiController
{
    public $modelClass = ChatConversation::class;

    public function actions(): array
    {
        $actions = parent::actions();
        // Replace defaults — we always scope by current user
        unset($actions['index'], $actions['view'], $actions['create'], $actions['update'], $actions['delete']);
        return $actions;
    }

    /** GET /api/chat/conversations */
    public function actionIndex(): array
    {
        $user = AuthController::authenticateByToken();

        $rows = (new \yii\db\Query())
            ->select([
                'c.*',
                'unread_count' => new Expression(
                    '(SELECT COUNT(*) FROM {{%chat_message}} m
                      WHERE m.conversation_id = c.id
                        AND m.author_id <> :uid
                        AND (p.last_read_message_id IS NULL OR m.id > p.last_read_message_id))'
                ),
            ])
            ->from(['c' => '{{%chat_conversation}}'])
            ->innerJoin(['p' => '{{%chat_participant}}'], 'p.conversation_id = c.id AND p.user_id = :uid')
            ->orderBy([
                new Expression('COALESCE(c.last_message_at, c.created_at) DESC'),
                'c.id' => SORT_DESC,
            ])
            ->params([':uid' => $user->id])
            ->all();

        $convIds = array_column($rows, 'id');
        $participantsByConv = $this->loadParticipants($convIds);
        $lastMsgByConv = $this->loadLastMessages($convIds);

        $result = [];
        foreach ($rows as $r) {
            $cid = (int) $r['id'];
            $result[] = [
                'id' => $cid,
                'kind' => $r['kind'],
                'title' => $r['title'],
                'subtitle' => $r['subtitle'],
                'project_id' => $r['project_id'] !== null ? (int) $r['project_id'] : null,
                'created_by' => $r['created_by'] !== null ? (int) $r['created_by'] : null,
                'last_message_at' => $r['last_message_at'],
                'created_at' => $r['created_at'],
                'updated_at' => $r['updated_at'],
                'unread' => (int) $r['unread_count'],
                'participants' => $participantsByConv[$cid] ?? [],
                'lastMessage' => $lastMsgByConv[$cid] ?? null,
            ];
        }
        return $result;
    }

    /** GET /api/chat/conversations/<id> */
    public function actionView(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $conv = $this->findConversationForUser($id, $user->id);

        $participants = $this->loadParticipants([$id])[$id] ?? [];
        $lastMsg = $this->loadLastMessages([$id])[$id] ?? null;
        $myPart = ChatParticipant::findOne(['conversation_id' => $id, 'user_id' => $user->id]);

        $unread = (int) ChatMessage::find()
            ->where(['conversation_id' => $id])
            ->andWhere(['<>', 'author_id', $user->id])
            ->andFilterWhere(['>', 'id', $myPart->last_read_message_id])
            ->count();

        return [
            'id' => $conv->id,
            'kind' => $conv->kind,
            'title' => $conv->title,
            'subtitle' => $conv->subtitle,
            'project_id' => $conv->project_id,
            'created_by' => $conv->created_by,
            'last_message_at' => $conv->last_message_at,
            'created_at' => $conv->created_at,
            'updated_at' => $conv->updated_at,
            'unread' => $unread,
            'participants' => $participants,
            'lastMessage' => $lastMsg,
        ];
    }

    /**
     * POST /api/chat/conversations
     * Body: { kind: 'direct'|'group', title?, subtitle?, project_id?, participant_ids: int[] }
     */
    public function actionCreate(): array
    {
        $user = AuthController::authenticateByToken();
        $body = Yii::$app->request->getBodyParams();

        $kind = $body['kind'] ?? 'direct';
        if (!in_array($kind, ['direct', 'group'], true)) {
            throw new BadRequestHttpException('Invalid kind');
        }

        $participantIds = array_values(array_unique(array_map('intval', $body['participant_ids'] ?? [])));
        $participantIds = array_values(array_filter($participantIds, fn($id) => $id > 0 && $id !== (int) $user->id));

        if ($kind === 'direct') {
            if (count($participantIds) !== 1) {
                throw new BadRequestHttpException('Direct chat requires exactly one other participant');
            }
            $other = (int) $participantIds[0];
            // Try to find existing direct conversation
            $existingId = (new \yii\db\Query())
                ->select('p1.conversation_id')
                ->from(['p1' => '{{%chat_participant}}'])
                ->innerJoin(['p2' => '{{%chat_participant}}'], 'p2.conversation_id = p1.conversation_id')
                ->innerJoin(['c' => '{{%chat_conversation}}'], 'c.id = p1.conversation_id')
                ->where(['c.kind' => 'direct', 'p1.user_id' => $user->id, 'p2.user_id' => $other])
                ->scalar();
            if ($existingId) {
                return $this->actionView((int) $existingId);
            }
        }

        if ($kind === 'group' && count($participantIds) === 0) {
            throw new BadRequestHttpException('Group chat requires at least one other participant');
        }

        $tx = Yii::$app->db->beginTransaction();
        try {
            $conv = new ChatConversation();
            $conv->kind = $kind;
            $conv->title = isset($body['title']) ? (string) $body['title'] : null;
            $conv->subtitle = isset($body['subtitle']) ? (string) $body['subtitle'] : null;
            $conv->project_id = !empty($body['project_id']) ? (int) $body['project_id'] : null;
            $conv->created_by = (int) $user->id;
            if (!$conv->save()) {
                throw new BadRequestHttpException('Failed to create conversation: ' . implode(', ', $conv->getFirstErrors()));
            }

            // Add creator + others
            $allUserIds = array_values(array_unique(array_merge([(int) $user->id], $participantIds)));
            foreach ($allUserIds as $uid) {
                $p = new ChatParticipant();
                $p->conversation_id = $conv->id;
                $p->user_id = $uid;
                $p->role = ($uid === (int) $user->id) ? 'owner' : 'member';
                if (!$p->save()) {
                    throw new BadRequestHttpException('Failed to add participant: ' . implode(', ', $p->getFirstErrors()));
                }
            }

            $tx->commit();
        } catch (\Throwable $e) {
            $tx->rollBack();
            throw $e;
        }

        Yii::$app->response->statusCode = 201;
        return $this->actionView((int) $conv->id);
    }

    /**
     * PATCH /api/chat/conversations/<id>
     * Body: { title?, subtitle?, add_user_ids?: int[], remove_user_ids?: int[] }
     */
    public function actionUpdate(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $conv = $this->findConversationForUser($id, $user->id);
        $body = Yii::$app->request->getBodyParams();

        if ($conv->kind === 'group') {
            $this->assertOwner($id, (int) $user->id);
            if (array_key_exists('title', $body)) {
                $conv->title = $body['title'] !== null ? (string) $body['title'] : null;
            }
            if (array_key_exists('subtitle', $body)) {
                $conv->subtitle = $body['subtitle'] !== null ? (string) $body['subtitle'] : null;
            }
            if (!$conv->save()) {
                throw new BadRequestHttpException('Failed to update: ' . implode(', ', $conv->getFirstErrors()));
            }

            $add = array_map('intval', $body['add_user_ids'] ?? []);
            foreach ($add as $uid) {
                if ($uid <= 0) continue;
                $exists = ChatParticipant::find()->where(['conversation_id' => $id, 'user_id' => $uid])->exists();
                if (!$exists) {
                    $p = new ChatParticipant();
                    $p->conversation_id = $id;
                    $p->user_id = $uid;
                    $p->role = 'member';
                    $p->save();
                }
            }

            $remove = array_map('intval', $body['remove_user_ids'] ?? []);
            foreach ($remove as $uid) {
                if ($uid <= 0 || $uid === (int) $user->id) continue; // can't remove self via this
                ChatParticipant::deleteAll(['conversation_id' => $id, 'user_id' => $uid]);
            }
        }

        return $this->actionView($id);
    }

    /** POST /api/chat/conversations/<id>/read  Body: { last_message_id?: int } */
    public function actionRead(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $this->findConversationForUser($id, $user->id);

        $body = Yii::$app->request->getBodyParams();
        $requestedLastId = isset($body['last_message_id']) ? (int) $body['last_message_id'] : null;
        if ($requestedLastId !== null) {
            $belongsToConversation = ChatMessage::find()
                ->where(['id' => $requestedLastId, 'conversation_id' => $id])
                ->exists();
            if (!$belongsToConversation) {
                throw new BadRequestHttpException('last_message_id does not belong to this conversation');
            }
        }
        $lastId = $requestedLastId;
        if ($lastId === null) {
            $lastId = (int) ChatMessage::find()
                ->where(['conversation_id' => $id, 'deleted_at' => null])
                ->max('id');
        }

        $part = ChatParticipant::findOne(['conversation_id' => $id, 'user_id' => $user->id]);
        $currentLastId = (int) ($part->last_read_message_id ?? 0);
        if ($part && $currentLastId < $lastId) {
            $part->last_read_message_id = $lastId;
            $part->save(false);
        }
        return ['ok' => true, 'last_read_message_id' => max($currentLastId, $lastId)];
    }

    /** DELETE /api/chat/conversations/<id> — leave (group) or delete (direct) */
    public function actionDelete(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $conv = $this->findConversationForUser($id, $user->id);
        $this->assertOwner($id, (int) $user->id);
        if ($conv->kind === 'group') {
            $conv->delete();
        } else {
            $conv->delete();
        }
        Yii::$app->response->statusCode = 204;
        return [];
    }

    // ── helpers ──

    private function findConversationForUser(int $id, int $userId): ChatConversation
    {
        $conv = ChatConversation::findOne($id);
        if (!$conv) {
            throw new NotFoundHttpException('Conversation not found');
        }
        $isMember = ChatParticipant::find()->where(['conversation_id' => $id, 'user_id' => $userId])->exists();
        if (!$isMember) {
            throw new ForbiddenHttpException('Not a participant');
        }
        return $conv;
    }

    private function assertOwner(int $conversationId, int $userId): void
    {
        $owner = ChatParticipant::find()
            ->where(['conversation_id' => $conversationId, 'user_id' => $userId, 'role' => 'owner'])
            ->exists();
        if (!$owner) {
            throw new ForbiddenHttpException('Только владелец чата может менять участников или удалять чат');
        }
    }

    /**
     * @return array<int, array<int, array{user_id:int, role:string, name:string, primary_role:?string, last_read_message_id:?int}>>
     */
    private function loadParticipants(array $convIds): array
    {
        if (empty($convIds)) return [];
        $rows = (new \yii\db\Query())
            ->select([
                'p.conversation_id',
                'p.user_id',
                'p.role',
                'p.last_read_message_id',
                'u.username',
                'e.name',
                'e.primary_role',
            ])
            ->from(['p' => '{{%chat_participant}}'])
            ->innerJoin(['u' => '{{%user}}'], 'u.id = p.user_id')
            ->leftJoin(['e' => '{{%employee}}'], 'e.user_id = u.id')
            ->where(['p.conversation_id' => $convIds])
            ->all();
        $byConv = [];
        foreach ($rows as $r) {
            $cid = (int) $r['conversation_id'];
            $byConv[$cid][] = [
                'user_id' => (int) $r['user_id'],
                'role' => $r['role'],
                'name' => $r['name'] ?: $r['username'],
                'primary_role' => $r['primary_role'] ?? null,
                'last_read_message_id' => $r['last_read_message_id'] !== null ? (int) $r['last_read_message_id'] : null,
            ];
        }
        return $byConv;
    }

    /** @return array<int, array|null> */
    private function loadLastMessages(array $convIds): array
    {
        if (empty($convIds)) return [];
        // For each conversation pick the message with MAX(id)
        $maxIds = (new \yii\db\Query())
            ->select(['conversation_id', 'max_id' => new Expression('MAX(id)')])
            ->from('{{%chat_message}}')
            ->where(['conversation_id' => $convIds, 'deleted_at' => null])
            ->groupBy('conversation_id')
            ->all();
        $ids = array_column($maxIds, 'max_id');
        if (empty($ids)) return [];
        $messages = ChatMessage::find()->where(['id' => $ids])->all();
        $byConv = [];
        foreach ($messages as $m) {
            $byConv[(int) $m->conversation_id] = [
                'id' => (int) $m->id,
                'conversation_id' => (int) $m->conversation_id,
                'author_id' => (int) $m->author_id,
                'text' => $m->text,
                'created_at' => $m->created_at,
                'attachments' => array_map(fn($a) => $a->toArray(), $m->attachments),
            ];
        }
        return $byConv;
    }
}
