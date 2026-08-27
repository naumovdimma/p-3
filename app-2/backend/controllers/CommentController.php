<?php

namespace backend\controllers;

use backend\models\Comment;

class CommentController extends BaseApiController
{
    public $modelClass = Comment::class;

    public function actions(): array
    {
        $actions = parent::actions();
        // No update/delete for comments
        unset($actions['update'], $actions['delete']);
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Comment::find();
        $projectId = \Yii::$app->request->get('project_id');
        if ($projectId) {
            $query->andWhere(['project_id' => $projectId]);
        }
        $taskId = \Yii::$app->request->get('task_id');
        if ($taskId) {
            $query->andWhere(['task_id' => $taskId]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['created_at' => SORT_ASC]],
            'pagination' => false,
        ]);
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
            ->select(['project_id', 'COUNT(*) as cnt'])
            ->where(['project_id' => $projectIds])
            ->groupBy('project_id')
            ->asArray()
            ->all();

        $result = [];
        foreach ($projectIds as $pid) {
            $result[(string) $pid] = 0;
        }
        foreach ($rows as $row) {
            $result[(string) $row['project_id']] = (int) $row['cnt'];
        }

        return $result;
    }
}
