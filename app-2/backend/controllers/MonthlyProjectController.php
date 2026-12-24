<?php

namespace backend\controllers;

use backend\models\MonthlyAddress;
use backend\models\MonthlyProject;
use backend\models\MonthlyServiceCycle;
use Yii;
use yii\web\NotFoundHttpException;

class MonthlyProjectController extends BaseApiController
{
    public $modelClass = MonthlyProject::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        unset($actions['create'], $actions['update'], $actions['delete']);
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = MonthlyProject::find();

        $status = Yii::$app->request->get('status');
        if ($status) {
            $query->andWhere(['status' => $status]);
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
            'sort' => ['defaultOrder' => ['updated_at' => SORT_DESC, 'id' => SORT_DESC]],
            'pagination' => ['pageSize' => 300],
        ]);
    }

    public function actionCreate(): array
    {
        $body = Yii::$app->request->getBodyParams();
        $addresses = $body['addresses'] ?? [];
        unset($body['addresses'], $body['cycles'], $body['documents']);

        $transaction = Yii::$app->db->beginTransaction();
        try {
            $model = new MonthlyProject();
            $model->load($body, '');
            if (!$model->save()) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['errors' => $model->errors];
            }
            $this->syncAddresses((int) $model->id, $addresses);
            $transaction->commit();
        } catch (\Throwable $exception) {
            $transaction->rollBack();
            throw $exception;
        }

        Yii::$app->response->statusCode = 201;
        return $this->hydrate((int) $model->id);
    }

    public function actionUpdate($id): array
    {
        $model = $this->findModel((int) $id);
        $body = Yii::$app->request->getBodyParams();
        $addresses = $body['addresses'] ?? null;
        unset($body['addresses'], $body['cycles'], $body['documents'], $body['id']);

        $transaction = Yii::$app->db->beginTransaction();
        try {
            $model->load($body, '');
            if (!$model->save()) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return ['errors' => $model->errors];
            }
            if (is_array($addresses)) {
                $this->syncAddresses((int) $model->id, $addresses);
            }
            $transaction->commit();
        } catch (\Throwable $exception) {
            $transaction->rollBack();
            throw $exception;
        }

        return $this->hydrate((int) $model->id);
    }

    public function actionDelete($id): array
    {
        $model = $this->findModel((int) $id);
        $model->delete();
        Yii::$app->response->statusCode = 204;
        return [];
    }

    public function actionSignContract($id): array
    {
        $m = $this->findModel((int) $id);
        if ($m->status === 'draft') {
            $m->status = 'work_start';
            if (!$m->save()) {
                Yii::$app->response->statusCode = 422;
                return ['errors' => $m->errors];
            }
        }
        return $this->hydrate((int) $m->id);
    }

    public function actionFinishSetup($id): array
    {
        $m = $this->findModel((int) $id);
        if (in_array($m->status, ['setup', 'draft'], true)) {
            $m->status = 'work_start';
            if (!$m->save()) {
                Yii::$app->response->statusCode = 422;
                return ['errors' => $m->errors];
            }
        }
        return $this->hydrate((int) $m->id);
    }

    public function actionToggleForceMajeure($id): array
    {
        $m = $this->findModel((int) $id);
        $m->force_majeure = !$m->force_majeure;
        if (!$m->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $m->errors];
        }
        return $this->hydrate((int) $m->id);
    }

    public function actionRenew($id): array
    {
        $src = $this->findModel((int) $id);
        $start = $src->contract_end_date
            ? date('Y-m-d', strtotime($src->contract_end_date . ' +1 day'))
            : date('Y-m-d');
        $end = date('Y-m-d', strtotime($start . ' +1 year'));

        $copy = new MonthlyProject();
        $copy->attributes = $src->attributes;
        $copy->id = null;
        $copy->isNewRecord = true;
        $copy->request_number = MonthlyProject::nextRequestNumber();
        $copy->title = $src->title . ' (перезаключение)';
        $copy->contract_start_date = $start;
        $copy->contract_end_date = $end;
        $copy->status = 'cp';
        $copy->payment_status = 'unpaid';
        $copy->force_majeure = false;
        $copy->renewal_notified = false;
        if (!$copy->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $copy->errors];
        }

        // Copy addresses.
        foreach ($src->addresses as $a) {
            $na = new MonthlyAddress();
            $na->monthly_project_id = (int) $copy->id;
            $na->address = $a->address;
            $na->object_type = $a->object_type;
            $na->sort_order = $a->sort_order;
            if (!$na->save()) {
                throw new \RuntimeException('Не удалось скопировать адрес monthly-проекта');
            }
        }

        Yii::$app->response->statusCode = 201;
        return $this->hydrate((int) $copy->id);
    }

    public function actionCreateCycleNow($id): array
    {
        $m = $this->findModel((int) $id);
        if (!in_array($m->status, ['work_start', 'first_month', 'recurring', 'payment'], true)) {
            Yii::$app->response->statusCode = 409;
            return ['message' => 'Проект не в активном ежемесячном статусе'];
        }
        $y = (int) date('Y');
        $mm = (int) date('n');
        if (self::cycleCovering($m, $y, $mm)) {
            Yii::$app->response->statusCode = 409;
            return ['message' => 'Цикл за этот период уже создан'];
        }
        $isFirst = !MonthlyServiceCycle::find()->where(['monthly_project_id' => $m->id])->exists();
        $months = $m->periodMonths();

        $c = new MonthlyServiceCycle();
        $c->monthly_project_id = (int) $m->id;
        $c->period_year = $y;
        $c->period_month = $mm;
        $c->period_months = $months;
        $c->billing_date = date('Y-m-d');
        $c->amount = $m->tariffAt(date('Y-m-d')) * $months;
        $c->is_first = $isFirst;
        if (!$c->save()) {
            throw new \RuntimeException('Не удалось создать цикл обслуживания');
        }

        if (in_array($m->status, ['work_start', 'first_month'], true)) {
            $m->status = 'recurring';
            if (!$m->save()) {
                throw new \RuntimeException('Не удалось обновить статус monthly-проекта');
            }
        }

        return $this->hydrate((int) $m->id);
    }

    // ─── Helpers ─────────────────────────────────────────────────────

    /**
     * Есть ли цикл, покрывающий указанный месяц (с учётом периодичности:
     * квартальный цикл покрывает 3 месяца от своего начала).
     */
    public static function cycleCovering(MonthlyProject $p, int $year, int $month): ?MonthlyServiceCycle
    {
        $target = $year * 12 + $month;
        /** @var MonthlyServiceCycle[] $cycles */
        $cycles = MonthlyServiceCycle::find()->where(['monthly_project_id' => $p->id])->all();
        foreach ($cycles as $c) {
            $start = ((int) $c->period_year) * 12 + (int) $c->period_month;
            $len = max(1, (int) ($c->period_months ?: 1));
            if ($target >= $start && $target < $start + $len) {
                return $c;
            }
        }
        return null;
    }

    private function findModel(int $id): MonthlyProject
    {
        $m = MonthlyProject::findOne($id);
        if (!$m) {
            throw new NotFoundHttpException('Monthly project not found');
        }
        return $m;
    }

    private function hydrate(int $id): array
    {
        $m = MonthlyProject::findOne($id);
        return $m->toArray([], ['addresses', 'cycles', 'documents']);
    }

    private function syncAddresses(int $projectId, array $addresses): void
    {
        MonthlyAddress::deleteAll(['monthly_project_id' => $projectId]);
        $sort = 0;
        foreach ($addresses as $a) {
            if (empty($a['address'])) {
                continue;
            }
            $model = new MonthlyAddress();
            $model->monthly_project_id = $projectId;
            $model->address = (string) $a['address'];
            $model->object_type = $a['object_type'] ?? null;
            $model->object_id = !empty($a['object_id']) ? (int) $a['object_id'] : null;
            $model->sort_order = $sort++;
            if (!$model->save()) {
                throw new \RuntimeException('Не удалось сохранить адрес monthly-проекта');
            }
        }
    }
}
