<?php

namespace backend\controllers;

use backend\models\Notification;
use Yii;
use yii\web\NotFoundHttpException;

class NotificationController extends BaseApiController
{
    public $modelClass = Notification::class;

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['index'], $actions['create'], $actions['update'], $actions['delete'], $actions['view']);
        return $actions;
    }

    /**
     * GET /api/notifications?unread_only=1&limit=20
     */
    public function actionIndex(): array
    {
        $user = AuthController::authenticateByToken();
        $req = Yii::$app->request;

        $unreadOnly = (bool) $req->get('unread_only', false);
        $limit = (int) $req->get('limit', 20);
        $limit = max(1, min(100, $limit));

        $query = Notification::find()
            ->where(['user_id' => (int) $user->id])
            ->orderBy(['id' => SORT_DESC])
            ->limit($limit);

        if ($unreadOnly) {
            $query->andWhere(['is_read' => false]);
        }

        $items = array_map(fn(Notification $n) => $n->toArray(), $query->all());

        $unreadCount = (int) Notification::find()
            ->where(['user_id' => (int) $user->id, 'is_read' => false])
            ->count();

        return [
            'items' => $items,
            'unread_count' => $unreadCount,
        ];
    }

    /**
     * POST /api/notifications/<id>/read
     */
    public function actionRead(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $n = Notification::findOne(['id' => $id, 'user_id' => (int) $user->id]);
        if (!$n) {
            throw new NotFoundHttpException('Notification not found');
        }
        if (!$n->is_read) {
            $n->is_read = true;
            $n->save(false);
        }
        return ['success' => true];
    }

    /**
     * POST /api/notifications/read-all
     */
    public function actionReadAll(): array
    {
        $user = AuthController::authenticateByToken();
        Notification::updateAll(['is_read' => true], ['user_id' => (int) $user->id, 'is_read' => false]);
        return ['success' => true];
    }

    /**
     * DELETE /api/notifications/<id>
     */
    public function actionDelete(int $id): array
    {
        $user = AuthController::authenticateByToken();
        $n = Notification::findOne(['id' => $id, 'user_id' => (int) $user->id]);
        if (!$n) {
            throw new NotFoundHttpException('Notification not found');
        }
        $n->delete();
        return ['success' => true];
    }

    /**
     * DELETE /api/notifications  — удаляет все уведомления пользователя
     */
    public function actionClear(): array
    {
        $user = AuthController::authenticateByToken();
        Notification::deleteAll(['user_id' => (int) $user->id]);
        return ['success' => true];
    }
}
