<?php

namespace backend\controllers;

use backend\models\TaskStatusOverride;
use Yii;
use yii\web\BadRequestHttpException;

/**
 * Centralized sync for auto-generated tasks: status, deadline, subtasks and
 * attachments (everything that used to live in the browser's localStorage).
 *
 * Endpoints:
 *   GET    /api/task-status-override            -> list of all overrides (or ?since=ISO for delta)
 *   PUT    /api/task-status-override/upsert     -> body { task_id, status?, deadline?, subtasks?, attachments?, updated_by? }
 *   DELETE /api/task-status-override/<task_id>  -> remove override (revert to default)
 */
class TaskStatusOverrideController extends BaseApiController
{
    public $modelClass = TaskStatusOverride::class;

    public function actions(): array
    {
        $actions = parent::actions();
        // Disable default create/update/delete to enforce our upsert semantics
        unset($actions['create'], $actions['update'], $actions['delete'], $actions['view']);
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function verbs(): array
    {
        return [
            'index' => ['GET'],
            'upsert' => ['PUT', 'POST'],
            'delete' => ['DELETE'],
        ];
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = TaskStatusOverride::find();
        $since = Yii::$app->request->get('since');
        if ($since) {
            $query->andWhere(['>=', 'updated_at', $since]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'pagination' => ['pageSize' => 5000],
        ]);
    }

    public function actionUpsert()
    {
        $body = Yii::$app->request->getBodyParams();
        $taskId = isset($body['task_id']) ? trim((string) $body['task_id']) : '';
        if ($taskId === '') {
            throw new BadRequestHttpException('task_id is required');
        }

        $hasStatus = array_key_exists('status', $body);
        $hasDeadline = array_key_exists('deadline', $body);
        $hasSubtasks = array_key_exists('subtasks', $body);
        $hasAttachments = array_key_exists('attachments', $body);

        if (!$hasStatus && !$hasDeadline && !$hasSubtasks && !$hasAttachments) {
            throw new BadRequestHttpException('nothing to update');
        }

        if ($hasStatus && $body['status'] !== null && !in_array($body['status'], ['todo', 'in_progress', 'done'], true)) {
            throw new BadRequestHttpException('invalid status');
        }

        $row = TaskStatusOverride::findOne(['task_id' => $taskId]);
        if (!$row) {
            $row = new TaskStatusOverride();
            $row->task_id = $taskId;
        }

        if ($hasStatus) {
            $row->status = $body['status'] !== null ? (string) $body['status'] : null;
        }
        if ($hasDeadline) {
            $d = $body['deadline'];
            $row->deadline = ($d === null || $d === '') ? null : (string) $d;
        }
        if ($hasSubtasks) {
            $row->subtasks = is_array($body['subtasks']) ? $body['subtasks'] : null;
        }
        if ($hasAttachments) {
            $row->attachments = is_array($body['attachments']) ? $body['attachments'] : null;
        }
        if (!empty($body['updated_by'])) {
            $row->updated_by = (string) $body['updated_by'];
        }

        if (!$row->isNewRecord && $row->isEmptyRecord()) {
            $row->delete();
            Yii::$app->response->statusCode = 204;
            return null;
        }

        if (!$row->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $row->getErrors()];
        }
        return $row;
    }

    public function actionDelete($id)
    {
        $row = TaskStatusOverride::findOne(['task_id' => $id]);
        if ($row) {
            $row->delete();
        }
        Yii::$app->response->statusCode = 204;
        return null;
    }
}
