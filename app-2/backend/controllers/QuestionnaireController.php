<?php

namespace backend\controllers;

use backend\models\Questionnaire;
use Yii;

class QuestionnaireController extends BaseApiController
{
    public $modelClass = Questionnaire::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Questionnaire::find();
        $projectId = Yii::$app->request->get('project_id');
        if ($projectId) {
            $query->andWhere(['project_id' => $projectId]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'pagination' => false,
        ]);
    }

    /**
     * Upsert questionnaire for a project.
     * POST /api/questionnaire/upsert
     * Body: { project_id: int, data: object }
     */
    public function actionUpsert(): Questionnaire
    {
        $projectId = (int) Yii::$app->request->post('project_id');
        $data = Yii::$app->request->post('data');

        if (!$projectId) {
            throw new \yii\web\BadRequestHttpException('project_id is required');
        }

        $model = Questionnaire::findOne(['project_id' => $projectId]);
        if (!$model) {
            $model = new Questionnaire();
            $model->project_id = $projectId;
        }
        $model->data = $data;

        if (!$model->save()) {
            throw new \yii\web\ServerErrorHttpException(
                'Failed to save questionnaire: ' . implode(', ', $model->getFirstErrors())
            );
        }

        return $model;
    }
}
