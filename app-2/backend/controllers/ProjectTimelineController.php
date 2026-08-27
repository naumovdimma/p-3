<?php

namespace backend\controllers;

use backend\models\ProjectTimeline;

class ProjectTimelineController extends BaseApiController
{
    public $modelClass = ProjectTimeline::class;

    public function actions(): array
    {
        $actions = parent::actions();
        // Read-only + create
        unset($actions['update'], $actions['delete']);
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = ProjectTimeline::find();
        $projectId = \Yii::$app->request->get('project_id');
        if ($projectId) {
            $query->andWhere(['project_id' => $projectId]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['created_at' => SORT_DESC]],
            'pagination' => false,
        ]);
    }
}
