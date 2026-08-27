<?php

namespace backend\controllers;

use backend\models\ChatAttachment;
use backend\models\ChatConversation;
use backend\models\ChatMessage;
use backend\models\ChatParticipant;
use backend\models\Notification;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\ForbiddenHttpException;
use yii\web\NotFoundHttpException;

class ChatMessageController extends BaseApiController
{
    public $modelClass = ChatMessage::class;

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['index'], $actions['view'], $actions['create'], $actions['update'], $actions['delete']);
        return $actions;
    }

    /**
     * GET /api/chat/conversations/<id>/messages?before=&after=&limit=
     * - before: message id, returns messages with id < before (paging back)
     * - after: message id, returns messages with id > after (polling new)
     * - limit: default 50, max 200
     */
    public function actionIndex(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $this->assertMember($id, (int) $user->id);

        $req = Yii::$app->request;
        $before = $req->get('before');
        $after = $req->get('after');
        $limit = (int) ($req->get('limit', 50));
        $limit = max(1, min(200, $limit));

        $query = ChatMessage::find()
            ->where(['conversation_id' => $id])
            ->andWhere(['deleted_at' => null]);

        if ($after !== null && $after !== '') {
            $query->andWhere(['>', 'id', (int) $after])->orderBy(['id' => SORT_ASC])->limit($limit);
        } elseif ($before !== null && $before !== '') {
            $query->andWhere(['<', 'id', (int) $before])->orderBy(['id' => SORT_DESC])->limit($limit);
        } else {
            $query->orderBy(['id' => SORT_DESC])->limit($limit);
        }

        $messages = $query->with('attachments')->all();

        // Always return ascending by id for the client
        usort($messages, fn($a, $b) => $a->id <=> $b->id);

        return array_map(fn(ChatMessage $m) => [
            'id' => (int) $m->id,
            'conversation_id' => (int) $m->conversation_id,
            'author_id' => (int) $m->author_id,
            'text' => $m->text,
            'created_at' => $m->created_at,
            'edited_at' => $m->edited_at,
            'attachments' => array_map(fn($a) => $a->toArray(), $m->attachments),
        ], $messages);
    }

    /**
     * POST /api/chat/conversations/<id>/messages
     * Body: { text?: string, attachment_ids?: int[] }
     */
    public function actionCreate(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $this->assertMember($id, (int) $user->id);

        $body = Yii::$app->request->getBodyParams();
        $text = isset($body['text']) ? trim((string) $body['text']) : '';
        $attachmentIds = array_values(array_unique(array_map('intval', $body['attachment_ids'] ?? [])));
        $attachmentIds = array_values(array_filter($attachmentIds, fn($x) => $x > 0));

        if ($text === '' && empty($attachmentIds)) {
            throw new BadRequestHttpException('Message must contain text or attachments');
        }

        $tx = Yii::$app->db->beginTransaction();
        try {
            $msg = new ChatMessage();
            $msg->conversation_id = $id;
            $msg->author_id = (int) $user->id;
            $msg->text = $text !== '' ? $text : null;
            if (!$msg->save()) {
                throw new BadRequestHttpException('Failed to save message: ' . implode(', ', $msg->getFirstErrors()));
            }

            if (!empty($attachmentIds)) {
                ChatAttachment::updateAll(
                    ['message_id' => $msg->id],
                    [
                        'and',
                        ['id' => $attachmentIds],
                        ['uploaded_by' => (int) $user->id],
                        ['message_id' => null],
                    ]
                );
            }

            // Touch conversation last_message_at
            Yii::$app->db->createCommand()->update(
                '{{%chat_conversation}}',
                ['last_message_at' => $msg->created_at],
                ['id' => $id]
            )->execute();

            // Auto-mark sender as read up to this message
            ChatParticipant::updateAll(
                ['last_read_message_id' => $msg->id],
                ['conversation_id' => $id, 'user_id' => $user->id]
            );

            // Notify other participants (skip muted and the author)
            $conv = ChatConversation::findOne($id);
            $convTitle = $conv && $conv->title ? $conv->title : 'Чат';
            $preview = $text !== '' ? mb_substr($text, 0, 200) : '📎 Вложение';
            $authorName = $user->username;
            $others = ChatParticipant::find()
                ->where(['conversation_id' => $id, 'muted' => false])
                ->andWhere(['<>', 'user_id', (int) $user->id])
                ->all();
            foreach ($others as $p) {
                Notification::push(
                    (int) $p->user_id,
                    'chat_message',
                    "Новое сообщение: {$convTitle}",
                    [
                        'body' => "{$authorName}: {$preview}",
                        'link' => "/chat?conversation={$id}",
                        'entity_type' => 'chat_conversation',
                        'entity_id' => $id,
                    ]
                );
            }

            $tx->commit();
        } catch (\Throwable $e) {
            $tx->rollBack();
            throw $e;
        }

        $msg->refresh();
        Yii::$app->response->statusCode = 201;
        return [
            'id' => (int) $msg->id,
            'conversation_id' => (int) $msg->conversation_id,
            'author_id' => (int) $msg->author_id,
            'text' => $msg->text,
            'created_at' => $msg->created_at,
            'attachments' => array_map(fn($a) => $a->toArray(), $msg->attachments),
        ];
    }

    /** DELETE /api/chat/messages/<id> — soft delete by author */
    public function actionDelete(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $msg = ChatMessage::findOne($id);
        if (!$msg) {
            throw new NotFoundHttpException('Message not found');
        }
        if ((int) $msg->author_id !== (int) $user->id) {
            throw new ForbiddenHttpException('Not the author');
        }
        $msg->deleted_at = date('Y-m-d H:i:s');
        $msg->text = null;
        $msg->save(false);
        Yii::$app->response->statusCode = 204;
        return [];
    }

    private function assertMember(int $convId, int $userId): void
    {
        if (!ChatConversation::find()->where(['id' => $convId])->exists()) {
            throw new NotFoundHttpException('Conversation not found');
        }
        if (!ChatParticipant::find()->where(['conversation_id' => $convId, 'user_id' => $userId])->exists()) {
            throw new ForbiddenHttpException('Not a participant');
        }
    }
}
