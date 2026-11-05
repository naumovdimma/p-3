<?php

namespace backend\controllers;

use backend\models\StageDeadline;
use Yii;

class StageDeadlineController extends BaseApiController
{
    public $modelClass = StageDeadline::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = StageDeadline::find();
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
     * Upsert stage deadline for a project.
     * POST /api/stage-deadline/upsert
     */
    public function actionUpsert(): StageDeadline
    {
        $projectId = (int) Yii::$app->request->post('project_id');
        $stage = Yii::$app->request->post('stage');
        $deadline = Yii::$app->request->post('deadline');

        if (!$projectId || !$stage || !$deadline) {
            throw new \yii\web\BadRequestHttpException('project_id, stage, and deadline are required');
        }

        $model = StageDeadline::findOne(['project_id' => $projectId, 'stage' => $stage]);
        if (!$model) {
            $model = new StageDeadline();
            $model->project_id = $projectId;
            $model->stage = $stage;
        }
        $model->deadline = $deadline;

        if (!$model->save()) {
            throw new \yii\web\ServerErrorHttpException(
                'Failed to save stage deadline: ' . implode(', ', $model->getFirstErrors())
            );
        }

        return $model;
    }

    /**
     * Remove an explicitly cleared stage deadline so the stage returns to the
     * original "—" state instead of keeping a stale overdue date.
     * POST /api/stage-deadline/clear
     */
    public function actionClear(): array
    {
        $projectId = (int) Yii::$app->request->post('project_id');
        $stage = (string) Yii::$app->request->post('stage');

        if (!$projectId || $stage === '') {
            throw new \yii\web\BadRequestHttpException('project_id and stage are required');
        }

        StageDeadline::deleteAll(['project_id' => $projectId, 'stage' => $stage]);
        return ['success' => true];
    }
}
