<?php

namespace backend\controllers;

use backend\models\Lead;
use backend\models\LeadActivity;
use backend\services\AuthorizationService;
use Yii;
use yii\data\ActiveDataProvider;
use yii\web\BadRequestHttpException;
use yii\web\ForbiddenHttpException;
use yii\web\NotFoundHttpException;

/** In-app interaction history and calendar entries that remain attached to a lead. */
class LeadActivityController extends BaseApiController
{
    public $modelClass = LeadActivity::class;

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['create'], $actions['update'], $actions['delete'], $actions['view']);
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): ActiveDataProvider
    {
        $query = LeadActivity::find();
        $leadId = Yii::$app->request->get('lead_id');
        if ($leadId !== null && $leadId !== '') {
            $lead = $this->findLead((int) $leadId);
            $query->andWhere(['lead_id' => $lead->id]);
        } else {
            $fromInput = (string) Yii::$app->request->get('from', '');
            $toInput = (string) Yii::$app->request->get('to', '');
            if ($fromInput === '' || $toInput === '') {
                throw new BadRequestHttpException('Передайте lead_id или корректный диапазон дат from/to.');
            }
            try {
                $from = new \DateTimeImmutable($fromInput);
                $to = new \DateTimeImmutable($toInput);
            } catch (\Throwable $error) {
                throw new BadRequestHttpException('Передайте lead_id или корректный диапазон дат from/to.');
            }
            if ($to < $from) {
                throw new BadRequestHttpException('Конец календарного диапазона не может быть раньше начала.');
            }
            if (($to->getTimestamp() - $from->getTimestamp()) > 94 * 86400) {
                throw new BadRequestHttpException('Диапазон календаря не может превышать 94 дня.');
            }
            $query->andWhere(['>=', 'scheduled_at', $from->format('Y-m-d H:i:sP')]);
            $query->andWhere(['<=', 'scheduled_at', $to->format('Y-m-d H:i:sP')]);
        }

        $this->applyAgentScope($query);
        return new ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['scheduled_at' => SORT_ASC]],
            'pagination' => false,
        ]);
    }

    public function actionCreate(): LeadActivity
    {
        $body = Yii::$app->request->getBodyParams();
        $lead = $this->findLead((int) ($body['lead_id'] ?? 0));
        $user = AuthorizationService::currentUser();

        $activity = new LeadActivity();
        $activity->setAttributes([
            'lead_id' => (int) $lead->id,
            'activity_type' => $body['activity_type'] ?? null,
            'scheduled_at' => $body['scheduled_at'] ?? null,
            'comment' => trim((string) ($body['comment'] ?? '')),
            'status' => 'planned',
            'created_by_user_id' => (int) $user->id,
        ], false);
        if (!$activity->save()) {
            Yii::$app->response->statusCode = 422;
            return $activity;
        }

        Yii::$app->response->statusCode = 201;
        return $activity;
    }

    public function actionUpdate(int $id): LeadActivity
    {
        $activity = LeadActivity::findOne($id);
        if (!$activity) {
            throw new NotFoundHttpException('Действие по лиду не найдено.');
        }
        $this->findLead((int) $activity->lead_id);

        $body = Yii::$app->request->getBodyParams();
        foreach (['activity_type', 'scheduled_at', 'comment', 'result', 'status'] as $attribute) {
            if (array_key_exists($attribute, $body)) {
                $activity->$attribute = $attribute === 'comment' || $attribute === 'result'
                    ? trim((string) $body[$attribute])
                    : $body[$attribute];
            }
        }

        if ($activity->status === 'completed' && trim((string) $activity->result) === '') {
            $activity->addError('result', 'Запишите итог разговора или встречи перед завершением.');
            Yii::$app->response->statusCode = 422;
            return $activity;
        }
        if (!$activity->save()) {
            Yii::$app->response->statusCode = 422;
            return $activity;
        }
        return $activity;
    }

    private function findLead(int $id): Lead
    {
        if ($id < 1) {
            throw new BadRequestHttpException('Укажите корректный идентификатор лида.');
        }
        $lead = Lead::findOne($id);
        if (!$lead) {
            throw new NotFoundHttpException('Лид не найден.');
        }
        $user = AuthorizationService::currentUser();
        if (AuthorizationService::role($user) === 'agent' && (int) $lead->agent_user_id !== (int) $user->id) {
            throw new ForbiddenHttpException('Недостаточно прав для этого лида.');
        }
        return $lead;
    }

    private function applyAgentScope($query): void
    {
        $user = AuthorizationService::currentUser();
        if (AuthorizationService::role($user) !== 'agent') {
            return;
        }
        $query->innerJoin('{{%lead}} l', 'l.id = {{%lead_activity}}.lead_id')
            ->andWhere(['l.agent_user_id' => (int) $user->id]);
    }

}
