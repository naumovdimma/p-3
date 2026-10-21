<?php

namespace backend\controllers;

use backend\models\FinancePlan;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\ConflictHttpException;
use yii\web\NotFoundHttpException;

class FinancePlanController extends BaseApiController
{
    public $modelClass = FinancePlan::class;

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['index'], $actions['view'], $actions['create'], $actions['update'], $actions['delete']);
        return $actions;
    }

    public function actionIndex(): array
    {
        $query = FinancePlan::find()->orderBy(['planned_date' => SORT_ASC, 'id' => SORT_ASC]);
        $query->andFilterWhere(['status' => Yii::$app->request->get('status')]);
        $query->andFilterWhere(['direction' => Yii::$app->request->get('direction')]);
        $start = Yii::$app->request->get('start');
        $end = Yii::$app->request->get('end');
        if ($start !== null && $start !== '') {
            $query->andWhere(['>=', 'planned_date', $start]);
        }
        if ($end !== null && $end !== '') {
            $query->andWhere(['<=', 'planned_date', $end]);
        }
        return $query->all();
    }

    public function actionCreate(): FinancePlan
    {
        $plan = new FinancePlan();
        $this->loadPlanFields($plan, Yii::$app->request->getBodyParams());
        $plan->status = FinancePlan::STATUS_PLANNED;
        $plan->created_by = $this->currentUserId();
        $plan->updated_by = $plan->created_by;
        if (!$plan->save()) {
            Yii::$app->response->statusCode = 422;
            return $plan;
        }
        Yii::$app->response->statusCode = 201;
        return $plan;
    }

    public function actionUpdate(): FinancePlan
    {
        $body = Yii::$app->request->getBodyParams();
        $id = (int) ($body['id'] ?? 0);
        if ($id < 1) {
            throw new BadRequestHttpException('Не указан плановый платёж');
        }
        $plan = FinancePlan::findOne($id);
        if (!$plan) {
            throw new NotFoundHttpException('Плановый платёж не найден');
        }
        if ($plan->status !== FinancePlan::STATUS_PLANNED) {
            throw new ConflictHttpException('Отменённый план нельзя редактировать');
        }
        $this->loadPlanFields($plan, $body);
        $plan->updated_by = $this->currentUserId();
        if (!$plan->save()) {
            Yii::$app->response->statusCode = 422;
        }
        return $plan;
    }

    public function actionCancel(): FinancePlan
    {
        $id = (int) (Yii::$app->request->getBodyParams()['id'] ?? 0);
        if ($id < 1) {
            throw new BadRequestHttpException('Не указан плановый платёж');
        }
        $plan = FinancePlan::findOne($id);
        if (!$plan) {
            throw new NotFoundHttpException('Плановый платёж не найден');
        }
        if ($plan->status === FinancePlan::STATUS_CANCELLED) {
            return $plan;
        }
        $plan->status = FinancePlan::STATUS_CANCELLED;
        $plan->updated_by = $this->currentUserId();
        if (!$plan->save(false, ['status', 'updated_by', 'updated_at'])) {
            throw new BadRequestHttpException('Не удалось отменить плановый платёж');
        }
        return $plan;
    }

    private function loadPlanFields(FinancePlan $plan, array $body): void
    {
        foreach (['direction', 'counterparty', 'purpose', 'project_name', 'contract_no', 'amount', 'planned_date'] as $field) {
            if (array_key_exists($field, $body)) {
                $plan->$field = $body[$field];
            }
        }
    }

    private function currentUserId(): int
    {
        return (int) Yii::$app->params['currentUser']->id;
    }
}
