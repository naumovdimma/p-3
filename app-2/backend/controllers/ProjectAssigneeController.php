<?php

namespace backend\controllers;

use backend\models\Employee;
use backend\models\Notification;
use backend\models\Project;
use backend\models\ProjectAssignee;
use Yii;

class ProjectAssigneeController extends BaseApiController
{
    public $modelClass = ProjectAssignee::class;

    /** Human-readable role slot labels used in notifications. */
    private const SLOT_LABELS = [
        'head_manager' => 'Главный менеджер',
        'object_manager' => 'Менеджер объекта',
        'engineer' => 'Инженер',
        'designer' => 'Проектировщик',
        'supply' => 'Снабжение',
        'tech_director' => 'Технический директор',
        'tender_specialist' => 'Тендерный специалист',
        'commissioning_engineer' => 'Инженер ПНР',
        'service_engineer' => 'Сервисная служба',
        'installation_team' => 'Монтажная бригада',
        'chief_accountant' => 'Главный бухгалтер',
        'accountant' => 'Бухгалтер',
    ];

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        unset($actions['create']);
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = ProjectAssignee::find();
        $projectId = \Yii::$app->request->get('project_id');
        if ($projectId) {
            $query->andWhere(['project_id' => $projectId]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'pagination' => false,
        ]);
    }

    /**
     * Creates an assignment and notifies the assigned employee.
     */
    public function actionCreate()
    {
        $body = Yii::$app->request->getBodyParams();
        $model = new ProjectAssignee();
        $model->load($body, '');

        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }

        $this->notifyAssignee($model);

        Yii::$app->response->statusCode = 201;
        return $model;
    }

    private function notifyAssignee(ProjectAssignee $model): void
    {
        try {
            $emp = Employee::findOne((int) $model->employee_id);
            if (!$emp || !$emp->user_id) {
                return;
            }
            $project = Project::findOne((int) $model->project_id);
            $projectName = $project ? $project->title : ('Проект #' . $model->project_id);
            $slot = self::SLOT_LABELS[$model->role_slot] ?? $model->role_slot;

            Notification::push(
                (int) $emp->user_id,
                'project_assigned',
                "Вас назначили на проект: {$projectName}",
                [
                    'body' => "Роль в проекте: {$slot}",
                    'link' => "/?project={$model->project_id}",
                    'entity_type' => 'project',
                    'entity_id' => (int) $model->project_id,
                ]
            );
        } catch (\Throwable $e) {
            Yii::warning('Assignee notification failed: ' . $e->getMessage(), __METHOD__);
        }
    }
}
