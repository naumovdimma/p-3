<?php

namespace backend\controllers;

use backend\models\Employee;
use backend\models\MaintenanceVisit;
use backend\services\AuthenticationService;
use Yii;
use yii\web\NotFoundHttpException;

class MaintenanceVisitController extends BaseApiController
{
    public $modelClass = MaintenanceVisit::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        unset($actions['create'], $actions['update']);
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = MaintenanceVisit::find()->with(['object', 'engineer', 'files', 'lastSavedByEmployee']);
        foreach (['object_id', 'monthly_project_id', 'status'] as $filter) {
            $value = Yii::$app->request->get($filter);
            if ($value !== null && $value !== '') {
                $query->andWhere([$filter => $filter === 'status' ? $value : (int) $value]);
            }
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['visit_date' => SORT_DESC, 'id' => SORT_DESC]],
            'pagination' => ['pageSize' => 100],
        ]);
    }

    public function actionCreate(): array
    {
        $body = Yii::$app->request->getBodyParams();
        unset($body['id'], $body['object'], $body['monthlyProject'], $body['engineer'], $body['files'], $body['last_saved_by_employee_id'], $body['last_saved_by_name'], $body['last_saved_at']);
        $model = new MaintenanceVisit();
        $model->load($body, '');
        $this->stampSave($model);
        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }
        Yii::$app->response->statusCode = 201;
        return $model->toArray();
    }

    public function actionUpdate($id): array
    {
        $model = $this->findModel((int) $id);
        $body = Yii::$app->request->getBodyParams();
        unset($body['object_id']);
        if ($model->visit_date && array_key_exists('visit_date', $body) && $body['visit_date'] !== $model->visit_date) {
            throw new \yii\web\ConflictHttpException('Для другой даты создайте новый выезд');
        }
        unset($body['id'], $body['object'], $body['monthlyProject'], $body['engineer'], $body['files'], $body['last_saved_by_employee_id'], $body['last_saved_by_name'], $body['last_saved_at']);
        $model->load($body, '');
        $this->stampSave($model);
        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }
        return $model->toArray();
    }

    private function stampSave(MaintenanceVisit $model): void
    {
        $model->last_saved_at = date('Y-m-d H:i:sP');
        try {
            $user = AuthenticationService::currentUser();
            $employee = Employee::findOne(['user_id' => $user->id]);
            if ($employee) {
                $model->last_saved_by_employee_id = (int) $employee->id;
                if (!$model->engineer_employee_id) {
                    $model->engineer_employee_id = (int) $employee->id;
                }
            }
        } catch (\Throwable $ignored) {
            // The API remains usable for technical imports without a session.
        }
    }

    private function findModel(int $id): MaintenanceVisit
    {
        $model = MaintenanceVisit::findOne($id);
        if (!$model) {
            throw new NotFoundHttpException('Запись ТО не найдена');
        }
        return $model;
    }
}
