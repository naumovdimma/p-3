<?php

namespace backend\controllers;

use backend\models\Employee;

class EmployeeController extends BaseApiController
{
    public $modelClass = Employee::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Employee::find();
        $role = \Yii::$app->request->get('role');
        if ($role) {
            $query->andWhere(['primary_role' => $role]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['id' => SORT_ASC]],
            'pagination' => ['pageSize' => 100],
        ]);
    }
}
