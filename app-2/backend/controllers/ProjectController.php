<?php

namespace backend\controllers;

use backend\models\Employee;
use backend\models\Lead;
use backend\models\Project;
use Yii;

class ProjectController extends BaseApiController
{
    public $modelClass = Project::class;

    /**
     * Roles allowed to create / edit projects.
     */
    private const PROJECT_EDITOR_ROLES = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin'];

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        // Override create so we can enforce role + link lead.
        unset($actions['create']);
        return $actions;
    }

    /**
     * Server-side write guard: read-only roles must not be able to modify or
     * delete projects even if they bypass the UI.
     */
    public function beforeAction($action)
    {
        if (!parent::beforeAction($action)) {
            return false;
        }
        if (in_array($action->id, ['update', 'delete'], true)) {
            [, , $role] = $this->resolveCurrentUser();
            if ($role !== null && !in_array($role, self::PROJECT_EDITOR_ROLES, true)) {
                Yii::$app->response->statusCode = 403;
                Yii::$app->response->data = ['message' => 'У вашей роли нет прав на изменение проектов.'];
                Yii::$app->response->send();
                return false;
            }
        }
        return true;
    }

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

    public function actionCreate()
    {
        [$user, , $role] = $this->resolveCurrentUser();

        // Role-based gating: only specific roles may create projects.
        // If we couldn't resolve a role (e.g. legacy token), allow — controllers higher up handle auth.
        if ($role !== null && !in_array($role, self::PROJECT_EDITOR_ROLES, true)) {
            Yii::$app->response->statusCode = 403;
            return ['message' => 'У вашей роли нет прав на создание проектов.'];
        }

        $body = Yii::$app->request->getBodyParams();
        $leadId = !empty($body['lead_id']) ? (int)$body['lead_id'] : null;
        $lead = $leadId ? Lead::findOne($leadId) : null;
        if ($lead) {
            $body['lead_id'] = (int)$lead->id;
        } else {
            unset($body['lead_id']);
            $leadId = null;
        }

        $model = new Project();
        $model->load($body, '');
        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }

        // Link the lead → project, if provided.
        if ($lead) {
            $lead->project_id = (int)$model->id;
            if ($model->object_id && empty($lead->object_id)) {
                $lead->object_id = (int)$model->object_id;
            }
            if ($lead->status === 'new' || empty($lead->status)) {
                $lead->status = 'called';
            }
            $lead->save(false);
        }

        Yii::$app->response->statusCode = 201;
        return $model;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Project::find();

        $expand = Yii::$app->request->get('expand');
        $column = Yii::$app->request->get('column');
        if ($column) {
            $query->andWhere(['column' => $column]);
        }
        $priority = Yii::$app->request->get('priority');
        if ($priority) {
            $query->andWhere(['priority' => $priority]);
        }
        $search = Yii::$app->request->get('search');
        if ($search) {
            $query->andWhere(['or',
                ['like', 'title', $search],
                ['like', 'client_name', $search],
                ['like', 'request_number', $search],
            ]);
        }

        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['updated_at' => SORT_DESC]],
            'pagination' => ['pageSize' => 200],
        ]);
    }
}
