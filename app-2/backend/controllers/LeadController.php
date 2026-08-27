<?php

namespace backend\controllers;

use backend\models\Employee;
use backend\models\Lead;
use Yii;

class LeadController extends BaseApiController
{
    public $modelClass = Lead::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        unset($actions['create']);
        return $actions;
    }

    /**
     * Try to resolve current user from JWT. Returns [User|null, Employee|null, role|null].
     */
    private function resolveCurrentUser(): array
    {
        try {
            $user = AuthController::authenticateByToken();
        } catch (\Throwable $e) {
            return [null, null, null];
        }
        $employee = Employee::findOne(['user_id' => $user->id]);
        $role = $employee ? $employee->primary_role : null;
        return [$user, $employee, $role];
    }

    /**
     * POST /lead — auto-mark agent leads when current user has role "agent".
     */
    public function actionCreate()
    {
        $model = new Lead();
        $body = Yii::$app->request->getBodyParams();

        [$user, , $role] = $this->resolveCurrentUser();
        $isAgentRole = $user && $role === 'agent';

        if ($isAgentRole) {
            $body['is_agent'] = true;
            $body['agent_user_id'] = $user->id;
            if (empty($body['source'])) {
                $body['source'] = $user->username ?? 'Агент';
            }
        } elseif (!empty($body['is_agent'])) {
            $body['is_agent'] = (bool)$body['is_agent'];
        }

        $model->load($body, '');
        if ($model->save()) {
            Yii::$app->response->statusCode = 201;
            return $model;
        }
        Yii::$app->response->statusCode = 422;
        return ['errors' => $model->errors];
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Lead::find();
        $search = Yii::$app->request->get('search');
        if ($search) {
            $query->andWhere(['or',
                ['like', 'name', $search],
                ['like', 'inn', $search],
                ['like', 'phone', $search],
            ]);
        }
        $status = Yii::$app->request->get('status');
        if ($status) {
            $query->andWhere(['status' => $status]);
        }
        if (Yii::$app->request->get('is_agent') !== null) {
            $query->andWhere(['is_agent' => (bool)Yii::$app->request->get('is_agent')]);
        }

        // Agents see only their own leads
        [$user, , $role] = $this->resolveCurrentUser();
        if ($user && $role === 'agent') {
            $query->andWhere(['agent_user_id' => $user->id]);
        }

        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['created_at' => SORT_DESC]],
            'pagination' => ['pageSize' => 50],
        ]);
    }
}
