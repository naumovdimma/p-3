<?php

namespace backend\controllers;

use backend\models\Employee;
use backend\models\MonthlyProject;
use backend\models\Task;
use backend\services\AuthorizationService;
use Yii;
use yii\web\ConflictHttpException;
use yii\db\IntegrityException;
use yii\db\ActiveQuery;
use yii\web\BadRequestHttpException;
use yii\web\ForbiddenHttpException;
use yii\web\NotFoundHttpException;

class TaskController extends BaseApiController
{
    public $modelClass = Task::class;

    // These roles can open both the task board and the monthly contract.
    private const CONTRACT_ASSIGNEE_LABELS = [
        'director' => 'Директор',
        'deputy_director' => 'Заместитель директора',
        'tech_director' => 'Тех. директор',
        'engineer' => 'Инженер',
        'service_engineer' => 'Сервисный инженер',
        'chief_accountant' => 'Гл. бухгалтер',
        'accountant' => 'Бухгалтер',
        'admin' => 'Администратор',
    ];

    private function contractAssignees(): ActiveQuery
    {
        return Employee::find()->alias('employee')->innerJoin('{{%user}} account', 'account.id = employee.user_id')
            ->where(['employee.is_active' => true, 'account.status' => 10,
                'employee.primary_role' => array_keys(self::CONTRACT_ASSIGNEE_LABELS)]);
    }

    public function actionContractAssignees(): array
    {
        return array_map(static fn (Employee $employee): array => [
            'id' => (int) $employee->id,
            'name' => $employee->name,
            'assignee_role' => self::CONTRACT_ASSIGNEE_LABELS[$employee->primary_role],
        ], $this->contractAssignees()->orderBy(['employee.name' => SORT_ASC, 'employee.id' => SORT_ASC])->all());
    }

    public function actionCreateContract(): Task
    {
        $body = Yii::$app->request->getBodyParams();
        $contractId = filter_var($body['monthly_project_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $contract = $contractId ? MonthlyProject::findOne($contractId) : null;
        if (!$contract) {
            throw new NotFoundHttpException('Договор CRM не найден');
        }
        $employeeId = filter_var($body['assignee_employee_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $employee = $employeeId ? $this->contractAssignees()->andWhere(['employee.id' => $employeeId])->one() : null;
        if (!$employee) {
            throw new BadRequestHttpException('Выберите сотрудника с активным доступом к задачам и договорам');
        }
        if (!is_string($body['deadline'] ?? null) || trim($body['deadline']) === '') {
            throw new BadRequestHttpException('Укажите срок задачи');
        }
        $description = is_string($body['description'] ?? null) ? trim($body['description']) : '';
        $user = Yii::$app->params['currentUser'];
        return $this->createManualTask([
            'project_id' => Task::MONTHLY_PROJECT_OFFSET + $contractId,
            'stage' => $contract->status,
            'title' => $body['title'] ?? '',
            'description' => 'Исполнитель: ' . $employee->name . ($description === '' ? '' : "\n" . $description),
            'assignee_role' => self::CONTRACT_ASSIGNEE_LABELS[$employee->primary_role],
            'assignee_employee_id' => (int) $employee->id,
            'deadline' => $body['deadline'],
            'priority' => $body['priority'] ?? 'medium',
            'status' => 'todo',
            'created_by' => $user->employee?->name ?: $user->username,
        ]);
    }

    public function checkAccess($action, $model = null, $params = [])
    {
        if (!$model instanceof Task) {
            return;
        }
        if (!$model->isAssignedContractTask()) {
            if ($action === 'update') {
                $body = Yii::$app->request->getBodyParams();
                $projectId = (int) ($body['project_id'] ?? $model->project_id);
                $employeeId = (int) ($body['assignee_employee_id'] ?? $model->assignee_employee_id);
                if ($projectId > Task::MONTHLY_PROJECT_OFFSET && $employeeId > 0) {
                    throw new BadRequestHttpException('Используйте назначение из карточки договора');
                }
            }
            return;
        }
        $canManage = in_array(Yii::$app->params['currentUserRole'], AuthorizationService::FINANCE, true);
        AuthorizationService::requireTaskAccess($model, Yii::$app->params['currentUser']);
        if ($action === 'update') {
            $allowed = $canManage ? ['status', 'deadline'] : ['status'];
            if (array_diff(array_keys(Yii::$app->request->getBodyParams()), $allowed)) {
                throw new ForbiddenHttpException('Эти поля задачи договора нельзя изменить');
            }
        }
    }

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['create']);
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function actionCreate(): Task
    {
        $body = Yii::$app->request->getBodyParams();
        if ((int) ($body['project_id'] ?? 0) > Task::MONTHLY_PROJECT_OFFSET && !empty($body['assignee_employee_id'])) {
            throw new BadRequestHttpException('Используйте назначение из карточки договора');
        }
        return $this->createManualTask($body);
    }

    private function createManualTask(array $body): Task
    {
        $projectId = (int) ($body['project_id'] ?? 0);
        $title = trim((string) ($body['title'] ?? ''));
        $stage = trim((string) ($body['stage'] ?? ''));
        $role = trim((string) ($body['assignee_role'] ?? ''));
        $normalized = Task::normalizeTitle($title);
        if (($body['is_manual'] ?? true) && $projectId && $title !== '' && $stage !== '' && $role !== '') {
            $existing = Task::find()->where([
                'project_id' => $projectId, 'stage' => $stage,
                'normalized_title' => $normalized, 'assignee_role' => $role,
                'visibility' => Task::VISIBILITY_ACTIVE,
            ])->orderBy(['id' => SORT_ASC])->one();
            if ($existing) {
                throw new ConflictHttpException(json_encode([
                    'message' => 'Такая активная задача уже существует. Откройте или используйте существующую задачу.',
                    'existing_task' => $existing->toArray(),
                ], JSON_UNESCAPED_UNICODE));
            }
        }
        $task = new Task();
        $task->load($body, '');
        $task->is_manual = (bool) ($body['is_manual'] ?? true);
        $task->visibility = Task::VISIBILITY_ACTIVE;
        try {
            $saved = $task->save();
        } catch (IntegrityException $e) {
            // The identity index is the final guard when two requests race.
            if (str_contains($e->getMessage(), 'uq_task_active_identity')) {
                $existing = Task::find()->where([
                    'project_id' => $projectId, 'stage' => $stage,
                    'normalized_title' => $normalized, 'assignee_role' => $role,
                    'visibility' => Task::VISIBILITY_ACTIVE,
                ])->orderBy(['id' => SORT_ASC])->one();
                throw new ConflictHttpException(json_encode([
                    'message' => 'Такая активная задача уже существует. Откройте или используйте существующую задачу.',
                    'existing_task' => $existing?->toArray(),
                ], JSON_UNESCAPED_UNICODE));
            }
            throw $e;
        }
        if (!$saved) {
            Yii::$app->response->statusCode = 422;
            return $task;
        }
        Yii::$app->response->statusCode = 201;
        return $task;
    }

    /** Materialize an auto-generated task once, keeping the operation idempotent. */
    public function actionSyncAuto(): Task
    {
        $body = Yii::$app->request->bodyParams;
        $projectId = (int) ($body['project_id'] ?? 0);
        $title = trim((string) ($body['title'] ?? ''));
        $stage = trim((string) ($body['stage'] ?? ''));
        $assigneeRole = trim((string) ($body['assignee_role'] ?? ''));
        $systemKey = trim((string) ($body['system_key'] ?? ''));
        if (!$projectId || $title === '' || $stage === '' || $assigneeRole === '') {
            throw new \yii\web\BadRequestHttpException('Недостаточно данных для синхронизации задачи');
        }

        $task = $systemKey !== '' ? Task::find()->where([
            'system_key' => $systemKey, 'visibility' => Task::VISIBILITY_ACTIVE,
        ])->one() : null;
        $task ??= Task::find()->where([
            'project_id' => $projectId, 'normalized_title' => Task::normalizeTitle($title), 'stage' => $stage,
            'assignee_role' => $assigneeRole, 'is_manual' => false,
            'visibility' => Task::VISIBILITY_ACTIVE,
        ])->orderBy(['id' => SORT_ASC])->one();

        if (!$task) {
            $task = new Task();
            $task->setAttributes([
                'project_id' => $projectId, 'title' => $title,
                'description' => $body['description'] ?? null,
                'assignee_role' => $assigneeRole, 'status' => $body['status'] ?? 'todo',
                'priority' => $body['priority'] ?? 'medium', 'deadline' => $body['deadline'] ?? null,
                'stage' => $stage, 'is_manual' => false, 'created_by' => 'auto-sync',
                'system_key' => $systemKey !== '' ? $systemKey : null,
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
        $query->andWhere(['visibility' => Task::VISIBILITY_ACTIVE]);
        if (!in_array(Yii::$app->params['currentUserRole'], AuthorizationService::FINANCE, true)) {
            $employeeId = (int) (Yii::$app->params['currentUser']->employee?->id ?? 0);
            $query->andWhere(['or',
                ['<=', Task::tableName() . '.project_id', Task::MONTHLY_PROJECT_OFFSET],
                [Task::tableName() . '.assignee_employee_id' => null],
                [Task::tableName() . '.assignee_employee_id' => $employeeId],
            ]);
        }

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
                    ['not in', 'p.column', ['completed', 'cancelled', 'archived']],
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
            'sort' => ['defaultOrder' => ['created_at' => SORT_DESC, 'id' => SORT_DESC]],
            'pagination' => ['pageSize' => 200],
        ]);
    }
}
