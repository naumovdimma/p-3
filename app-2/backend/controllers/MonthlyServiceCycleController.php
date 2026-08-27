<?php

namespace backend\controllers;

use backend\models\MonthlyProject;
use backend\models\MonthlyServiceCycle;
use Yii;
use yii\web\NotFoundHttpException;

class MonthlyServiceCycleController extends BaseApiController
{
    public $modelClass = MonthlyServiceCycle::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = MonthlyServiceCycle::find();
        $projectId = Yii::$app->request->get('monthly_project_id');
        if ($projectId) {
            $query->andWhere(['monthly_project_id' => (int) $projectId]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['period_year' => SORT_ASC, 'period_month' => SORT_ASC]],
            'pagination' => ['pageSize' => 500],
        ]);
    }

    public function actionMarkPaid($id): array
    {
        $c = $this->findCycle((int) $id);
        $c->paid = true;
        $c->paid_at = date('Y-m-d H:i:s');
        $c->save(false);
        $this->recomputeProjectAfterCycle($c);
        return $c->toArray([], ['documents']);
    }

    public function actionUnmarkPaid($id): array
    {
        $c = $this->findCycle((int) $id);
        $c->paid = false;
        $c->paid_at = null;
        $c->save(false);
        $this->recomputeProjectAfterCycle($c);
        return $c->toArray([], ['documents']);
    }

    public function actionGenerateDocs($id): array
    {
        $c = $this->findCycle((int) $id);
        $c->docs_generated = true;
        $c->save(false);
        $p = MonthlyProject::findOne((int) $c->monthly_project_id);
        if ($p && $p->status === 'recurring') {
            $p->status = 'payment';
            $p->save(false);
        }
        return $c->toArray([], ['documents']);
    }

    public function actionSaveSurvey($id): array
    {
        $c = $this->findCycle((int) $id);
        $body = Yii::$app->request->getBodyParams();
        $survey = $body['survey'] ?? $body;
        $survey['submitted_at'] = date('c');
        $c->survey = $survey;
        $c->save(false);
        return $c->toArray([], ['documents']);
    }

    /**
     * Reflect cycle changes onto the parent project's status/payment_status.
     */
    private function recomputeProjectAfterCycle(MonthlyServiceCycle $c): void
    {
        $p = MonthlyProject::findOne((int) $c->monthly_project_id);
        if (!$p) {
            return;
        }
        $cycles = MonthlyServiceCycle::find()->where(['monthly_project_id' => $p->id])->all();
        $anyUnpaid = false;
        foreach ($cycles as $x) {
            if (!$x->paid) {
                $anyUnpaid = true;
                break;
            }
        }
        $p->payment_status = $anyUnpaid ? 'unpaid' : 'paid';

        if (!$anyUnpaid && $p->status === 'payment') {
            $p->status = 'recurring';
        }
        if ($anyUnpaid && $p->status === 'recurring') {
            $needsPayment = false;
            foreach ($cycles as $x) {
                if (!$x->paid && $x->docs_generated) {
                    $needsPayment = true;
                    break;
                }
            }
            if ($needsPayment) {
                $p->status = 'payment';
            }
        }
        $p->save(false);
    }

    private function findCycle(int $id): MonthlyServiceCycle
    {
        $c = MonthlyServiceCycle::findOne($id);
        if (!$c) {
            throw new NotFoundHttpException('Cycle not found');
        }
        return $c;
    }
}
