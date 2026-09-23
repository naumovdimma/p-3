<?php

namespace backend\controllers;

use backend\models\ObjectPassport;
use backend\models\Employee;
use backend\services\AuthenticationService;
use Yii;
use yii\web\NotFoundHttpException;

class ObjectPassportController extends BaseApiController
{
    public $modelClass = ObjectPassport::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        unset($actions['create'], $actions['update']);
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = ObjectPassport::find();

        $status = Yii::$app->request->get('status');
        if ($status) {
            $query->andWhere(['status' => $status]);
        }
        $search = Yii::$app->request->get('search');
        if ($search) {
            $query->andWhere(['or',
                ['like', 'address', $search],
                ['like', 'object_code', $search],
                ['like', 'client_name', $search],
                ['like', 'tu_number', $search],
            ]);
        }

        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['updated_at' => SORT_DESC]],
            // The objects screen loads the complete passport registry once and
            // filters it locally. Do not silently truncate the registry at
            // the previous 300-row limit.
            'pagination' => false,
        ]);
    }

    public function actionCreate(): array
    {
        $body = Yii::$app->request->getBodyParams();
        unset($body['id'], $body['projects'], $body['monthlyProjects'], $body['leads'], $body['files']);

        $model = new ObjectPassport();
        $model->load($body, '');
        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }

        Yii::$app->response->statusCode = 201;
        return $model->toArray([], $model->extraFields());
    }

    public function actionUpdate($id): array
    {
        $model = $this->findModel((int) $id);
        $body = Yii::$app->request->getBodyParams();
        unset($body['id'], $body['projects'], $body['monthlyProjects'], $body['leads'], $body['files']);

        if (($body['verification_status'] ?? null) === 'verified') {
            $body['verified_at'] = $body['verified_at'] ?? date('Y-m-d H:i:sP');
            try {
                $user = AuthenticationService::currentUser();
                $employee = Employee::findOne(['user_id' => $user->id]);
                if ($employee) {
                    $body['verified_by_employee_id'] = (int) $employee->id;
                }
            } catch (\Throwable $ignored) {
                // Keep the status change available for trusted technical imports.
            }
        } elseif (($body['verification_status'] ?? null) === 'ai_created') {
            $body['verified_at'] = null;
            $body['verified_by_employee_id'] = null;
        }

        $model->load($body, '');
        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }

        return $model->toArray([], $model->extraFields());
    }

    private function findModel(int $id): ObjectPassport
    {
        $model = ObjectPassport::findOne($id);
        if (!$model) {
            throw new NotFoundHttpException('Паспорт объекта не найден');
        }
        return $model;
    }
}
