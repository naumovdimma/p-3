<?php

namespace backend\controllers;

use backend\models\ProjectStageData;
use Yii;

class ProjectStageDataController extends BaseApiController
{
    public $modelClass = ProjectStageData::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = ProjectStageData::find();
        $projectId = Yii::$app->request->get('project_id');
        if ($projectId) {
            $query->andWhere(['project_id' => $projectId]);
        }
        $stage = Yii::$app->request->get('stage');
        if ($stage) {
            $query->andWhere(['stage' => $stage]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'pagination' => false,
        ]);
    }

    /**
     * Upsert stage data for a project.
     * POST /api/project-stage-data/upsert
     * Body: { project_id: int, stage: string, data: object }
     */
    public function actionUpsert(): ProjectStageData
    {
        $projectId = (int) Yii::$app->request->post('project_id');
        $stage = Yii::$app->request->post('stage');
        $data = Yii::$app->request->post('data');

        if (!$projectId || !$stage) {
            throw new \yii\web\BadRequestHttpException('project_id and stage are required');
        }

        $model = ProjectStageData::findOne(['project_id' => $projectId, 'stage' => $stage]);
        if (!$model) {
            $model = new ProjectStageData();
            $model->project_id = $projectId;
            $model->stage = $stage;
        }
        $model->data = $data;

        if (!$model->save()) {
            throw new \yii\web\ServerErrorHttpException(
                'Failed to save stage data: ' . implode(', ', $model->getFirstErrors())
            );
        }

        return $model;
    }

    /**
     * Bulk upsert all stages for a project.
     * POST /api/project-stage-data/bulk-upsert
     * Body: { project_id: int, stages: { sales: {...}, supply: {...}, ... } }
     */
    public function actionBulkUpsert(): array
    {
        $projectId = (int) Yii::$app->request->post('project_id');
        $stages = Yii::$app->request->post('stages');

        if (!$projectId || !is_array($stages)) {
            throw new \yii\web\BadRequestHttpException('project_id and stages object are required');
        }

        $results = [];
        foreach ($stages as $stage => $data) {
            $model = ProjectStageData::findOne(['project_id' => $projectId, 'stage' => $stage]);
            if (!$model) {
                $model = new ProjectStageData();
                $model->project_id = $projectId;
                $model->stage = $stage;
            }
            $model->data = $data;
            if (!$model->save()) {
                throw new \yii\web\ServerErrorHttpException(
                    "Failed to save stage '$stage': " . implode(', ', $model->getFirstErrors())
                );
            }
            $results[] = $model;
        }

        return $results;
    }

    /**
     * Merge only the supplied keys into one stage row. Partial writes avoid
     * carrying unrelated stale fields when text inputs update quickly.
     * POST /api/project-stage-data/patch
     * Body: { project_id: int, stage: string, data: object }
     */
    public function actionPatch(): ProjectStageData
    {
        $projectId = (int) Yii::$app->request->post('project_id');
        $stage = (string) Yii::$app->request->post('stage');
        $data = Yii::$app->request->post('data');
        if (!$projectId || !$stage || !is_array($data)) {
            throw new \yii\web\BadRequestHttpException('project_id, stage and data object are required');
        }

        $transaction = Yii::$app->db->beginTransaction();
        try {
            // The client serializes edits; array_replace keeps this endpoint
            // safe for partial callers without replacing unrelated stage keys.
            $model = ProjectStageData::findOne(['project_id' => $projectId, 'stage' => $stage]);
            if (!$model) {
                $model = new ProjectStageData(['project_id' => $projectId, 'stage' => $stage, 'data' => []]);
            }
            $current = is_array($model->data) ? $model->data : [];
            $model->data = array_replace($current, $data);
            if (!$model->save()) {
                throw new \yii\web\ServerErrorHttpException(
                    'Failed to patch stage data: ' . implode(', ', $model->getFirstErrors())
                );
            }
            $transaction->commit();
            return $model;
        } catch (\Throwable $exception) {
            $transaction->rollBack();
            throw $exception;
        }
    }
}
