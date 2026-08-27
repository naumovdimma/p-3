<?php

namespace backend\controllers;

use backend\models\TaskPattern;
use Yii;

class TaskPatternController extends BaseApiController
{
    public $modelClass = TaskPattern::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = TaskPattern::find();

        $stage = Yii::$app->request->get('stage');
        if ($stage) {
            $query->andWhere(['stage' => $stage]);
        }
        $role = Yii::$app->request->get('assignee_role');
        if ($role) {
            $query->andWhere(['assignee_role' => $role]);
        }
        $activeOnly = Yii::$app->request->get('active_only');
        if ($activeOnly) {
            $query->andWhere(['is_active' => true]);
        }

        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['stage' => SORT_ASC, 'sort_order' => SORT_ASC, 'id' => SORT_ASC]],
            'pagination' => ['pageSize' => 500],
        ]);
    }
}
