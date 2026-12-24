<?php

namespace backend\controllers;

use backend\models\Comment;
use backend\services\CommentTargetService;
use backend\services\AuthorizationService;
use Yii;
use yii\web\BadRequestHttpException;

class CommentController extends BaseApiController
{
    public $modelClass = Comment::class;

    public function actions(): array
    {
        $actions = parent::actions();
        // No update/delete for comments
        unset($actions['update'], $actions['delete']);
        unset($actions['create']);
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function checkAccess($action, $model = null, $params = [])
    {
        if ($model instanceof Comment) {
            CommentTargetService::resolveForUser($model->entity_type, $model->entity_id, 'read');
        }
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Comment::find();
        [$type, $id] = $this->targetParams();
        CommentTargetService::resolveForUser($type, $id, 'read');
        $query->andWhere(['entity_type' => $type, 'entity_id' => $id]);
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['created_at' => SORT_ASC]],
            'pagination' => false,
        ]);
    }

    public function actionCreate()
    {
        $body = Yii::$app->request->getBodyParams();
        [$type, $id] = $this->targetParams($body);
        $user = AuthorizationService::currentUser();
        CommentTargetService::resolveForUser($type, $id, 'create', $user);

        $model = new Comment();
        $model->load($body, '');
        $model->entity_type = $type;
        $model->entity_id = $id;
        $model->author_name = $user->username;
        $model->author_role = AuthorizationService::role($user);
        // Legacy columns stay populated for old consumers during the transition.
        $model->project_id = $type === 'project' ? $id : ($model->project_id ?: null);
        $model->task_id = $type === 'task' ? (string) $id : ($model->task_id ?: null);
        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }
        Yii::$app->response->statusCode = 201;
        return $model;
    }

    /**
     * GET /api/comment/counts?project_ids=1,2,3
     * Returns { "1": 4, "2": 0, "3": 7 }
     */
    public function actionCounts(): array
    {
        $ids = \Yii::$app->request->get('project_ids', '');
        if (!$ids) {
            return [];
        }
        $projectIds = array_filter(array_map('intval', explode(',', $ids)));
        if (empty($projectIds)) {
            return [];
        }

        $rows = Comment::find()
            ->select(['entity_id', 'COUNT(*) as cnt'])
            ->where(['entity_type' => 'project', 'entity_id' => $projectIds])
            ->groupBy('entity_id')
            ->asArray()
            ->all();

        $result = [];
        foreach ($projectIds as $pid) {
            $result[(string) $pid] = 0;
        }
        foreach ($rows as $row) {
            $result[(string) $row['entity_id']] = (int) $row['cnt'];
        }

        return $result;
    }

    /** @return array{0:string,1:int} */
    private function targetParams(?array $body = null): array
    {
        $source = $body ?: Yii::$app->request->get();
        if (isset($source['project_id']) || isset($source['task_id'])) {
            throw new BadRequestHttpException('Используйте явную пару entity_type/entity_id');
        }
        $type = (string) ($source['entity_type'] ?? '');
        $id = $source['entity_id'] ?? null;
        CommentTargetService::resolve($type, $id);
        return [$type, (int) $id];
    }
}
