<?php

namespace backend\controllers;

use backend\models\Task;
use Yii;

class TaskController extends BaseApiController
{
    public $modelClass = Task::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    /** Materialize an auto-generated task once, keeping the operation idempotent. */
    public function actionSyncAuto(): Task
    {
        $body = Yii::$app->request->bodyParams;
        $projectId = (int) ($body['project_id'] ?? 0);
        $title = trim((string) ($body['title'] ?? ''));
        $stage = trim((string) ($body['stage'] ?? ''));
        $assigneeRole = trim((string) ($body['assignee_role'] ?? ''));
        if (!$projectId || $title === '' || $stage === '' || $assigneeRole === '') {
            throw new \yii\web\BadRequestHttpException('Недостаточно данных для синхронизации задачи');
        }

        $task = Task::find()->where([
            'project_id' => $projectId, 'title' => $title, 'stage' => $stage,
            'assignee_role' => $assigneeRole, 'is_manual' => false,
        ])->orderBy(['id' => SORT_ASC])->one();

        if (!$task) {
            $task = new Task();
            $task->setAttributes([
                'project_id' => $projectId, 'title' => $title,
                'description' => $body['description'] ?? null,
                'assignee_role' => $assigneeRole, 'status' => $body['status'] ?? 'todo',
                'priority' => $body['priority'] ?? 'medium', 'deadline' => $body['deadline'] ?? null,
                'stage' => $stage, 'is_manual' => false, 'created_by' => 'auto-sync',
            ], false);
            if (!$task->save()) {
                throw new \yii\web\ServerErrorHttpException(
                    'Не удалось синхронизировать задачу: ' . implode(', ', $task->getFirstErrors())
                );
            }
            Yii::$app->response->statusCode = 201;
        }
        return $task;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Task::find();

        $projectId = \Yii::$app->request->get('project_id');
        if ($projectId) {
            $query->andWhere(['project_id' => $projectId]);
        } elseif (!\Yii::$app->request->get('include_closed')) {
            // Keep the active pool free of tasks belonging to closed ordinary
            // projects.  Monthly-service tasks use reserved project IDs and do
            // not have a row in project, so the LEFT JOIN must keep them.
            $query->leftJoin('{{%project}} p', 'p.id = {{%task}}.project_id')
                ->andWhere([
                    'or',
                    ['p.column' => null],
                    ['not in', 'p.column', ['completed', 'cancelled']],
                ]);
        }
        $stage = \Yii::$app->request->get('stage');
        if ($stage) {
            $query->andWhere(['stage' => $stage]);
        }
        $assigneeRole = \Yii::$app->request->get('assignee_role');
        if ($assigneeRole) {
            $query->andWhere(['assignee_role' => $assigneeRole]);
        }
        $status = \Yii::$app->request->get('status');
        if ($status) {
            $query->andWhere(['status' => $status]);
        }
        // Exclude subtasks from top-level listing unless explicitly requested
        $includeSubtasks = \Yii::$app->request->get('include_subtasks');
        if (!$includeSubtasks) {
            $query->andWhere(['parent_id' => null]);
        }

        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['created_at' => SORT_DESC]],
            'pagination' => ['pageSize' => 200],
        ]);
    }
}
