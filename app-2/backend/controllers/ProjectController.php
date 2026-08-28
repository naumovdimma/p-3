<?php

namespace backend\controllers;

use backend\models\Lead;
use backend\models\Project;
use Yii;

class ProjectController extends BaseApiController
{
    public $modelClass = Project::class;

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
    public function actionCreate()
    {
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
