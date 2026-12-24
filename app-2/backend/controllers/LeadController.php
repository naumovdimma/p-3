<?php

namespace backend\controllers;

use backend\models\Employee;
use backend\models\Lead;
use backend\services\LeadConversionService;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\NotFoundHttpException;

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

    /**
     * POST /lead/<id>/convert
     * Body: { project_id?: number }
     *
     * Converts the lead into a new project (default) or links an existing one.
     * The response contains both updated records so the UI does not need a
     * second round-trip to show the connection.
     */
    public function actionConvert(int $id): array
    {
        $lead = Lead::findOne($id);
        if (!$lead) {
            throw new NotFoundHttpException('Лид не найден');
        }

        $body = Yii::$app->request->getBodyParams();
        $projectId = null;
        if (isset($body['project_id']) && $body['project_id'] !== '' && $body['project_id'] !== null) {
            $projectId = (int) $body['project_id'];
            if ($projectId < 1) {
                throw new BadRequestHttpException('Некорректный проект');
            }
        }

        $objectId = null;
        if (isset($body['object_id']) && $body['object_id'] !== '' && $body['object_id'] !== null) {
            $objectId = (int) $body['object_id'];
            if ($objectId < 1) {
                throw new BadRequestHttpException('Некорректный объект');
            }
        }

        $result = LeadConversionService::convert($lead, $projectId, $objectId);
        Yii::$app->response->statusCode = 200;
        return [
            'lead' => $result['lead'],
            // The card is opened right after conversion, so return the expanded
            // relations instead of an extra round-trip for the questionnaire.
            'project' => $result['project']->toArray([], ['stageData', 'questionnaire']),
            'conversion' => $result['conversion'],
        ];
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
            'sort' => ['defaultOrder' => ['created_at' => SORT_DESC, 'id' => SORT_DESC]],
            'pagination' => ['pageSize' => 50],
        ]);
    }
}
