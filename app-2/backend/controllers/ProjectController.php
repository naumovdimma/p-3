<?php

namespace backend\controllers;

use backend\models\Lead;
use backend\models\Project;
use backend\models\ProjectTimeline;
use backend\models\Task;
use backend\services\AuthorizationService;
use backend\services\InstallerAssignmentService;
use backend\services\DesignerAssignmentService;
use backend\services\SurveyAssignmentService;
use backend\services\ProjectTaskCleanupService;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\NotFoundHttpException;

class ProjectController extends BaseApiController
{
    private const STAGES = [
        'incoming', 'sales_quiz', 'cp_approval', 'supply', 'installation',
        'mounting', 'commissioning', 'handover_112', 'documents',
        'maintenance', 'completed', 'cancelled',
    ];

    public $modelClass = Project::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        // Override create so we can enforce role + link lead.
        unset($actions['create']);
        return $actions;
    }

    /** PATCH/PUT /api/project/<id>; records confirmed stage changes server-side. */
    public function actionUpdate(int $id): Project
    {
        $project = Project::findOne($id);
        if (!$project) {
            throw new NotFoundHttpException('Project not found');
        }

        $body = Yii::$app->request->getBodyParams();
        $from = (string) $project->column;
        $to = array_key_exists('column', $body) ? (string) $body['column'] : $from;
        if ($to !== '' && !in_array($to, self::STAGES, true)) {
            throw new BadRequestHttpException('Unknown project stage');
        }

        $changedStage = $to !== $from;
        $user = AuthorizationService::currentUser();
        $transaction = Yii::$app->db->beginTransaction();
        try {
            $project->load($body, '');
            if (!$project->save()) {
                $transaction->rollBack();
                Yii::$app->response->statusCode = 422;
                return $project;
            }

            $deletedUnfinishedTasks = 0;
            if (ProjectTaskCleanupService::isClosed($to)) {
                $preservedDoneTasks = (int) Task::find()
                    ->where(['project_id' => (int) $project->id, 'status' => 'done'])
                    ->count();
                $deletedUnfinishedTasks = ProjectTaskCleanupService::deleteUnfinished((int) $project->id, $to);
                Yii::warning([
                    'project_id' => (int) $project->id,
                    'stage' => $to,
                    'deleted_unfinished_tasks' => $deletedUnfinishedTasks,
                    'preserved_done_tasks' => $preservedDoneTasks,
                ], 'project.task_cleanup');
            }

            if ($changedStage) {
                $timeline = new ProjectTimeline();
                $timeline->project_id = $project->id;
                $timeline->action = 'stage_changed';
                $timeline->from_column = $from;
                $timeline->to_column = $to;
                $timeline->user_name = $user->username;
                if (!$timeline->save()) {
                    throw new \RuntimeException('Failed to record project stage change');
                }
            }
            $transaction->commit();
        } catch (\Throwable $exception) {
            $transaction->rollBack();
            throw $exception;
        }

        return $project;
    }

    public function actionAssignInstaller(int $id): array
    {
        $project = Project::findOne($id);
        if (!$project) throw new NotFoundHttpException('Project not found');
        $result = InstallerAssignmentService::assign($project, (int) Yii::$app->request->post('employee_id'));
        return ['success' => true] + $result;
    }

    public function actionRequestInstaller(int $id): array
    {
        $project = Project::findOne($id);
        if (!$project) throw new NotFoundHttpException('Project not found');
        return ['success' => true] + InstallerAssignmentService::request($project);
    }

    public function actionRequestDesigner(int $id): array
    {
        $project = Project::findOne($id);
        if (!$project) throw new NotFoundHttpException('Project not found');
        return ['success' => true] + DesignerAssignmentService::request($project);
    }

    public function actionAssignDesigner(int $id): array
    {
        $project = Project::findOne($id);
        if (!$project) throw new NotFoundHttpException('Project not found');
        return ['success' => true] + DesignerAssignmentService::assign($project, (int) Yii::$app->request->post('employee_id'));
    }

    public function actionUnassignDesigner(int $id): array
    {
        $project = Project::findOne($id); if (!$project) throw new NotFoundHttpException('Project not found');
        DesignerAssignmentService::unassign($project); return ['success' => true];
    }

    public function actionRequestSurvey(int $id): array
    {
        $project = Project::findOne($id); if (!$project) throw new NotFoundHttpException('Project not found');
        return ['success' => true] + SurveyAssignmentService::request($project);
    }

    public function actionAssignSurvey(int $id): array
    {
        $project = Project::findOne($id); if (!$project) throw new NotFoundHttpException('Project not found');
        return ['success' => true] + SurveyAssignmentService::assign($project, (int) Yii::$app->request->post('employee_id'));
    }

    public function actionUnassignSurvey(int $id): array
    {
        $project = Project::findOne($id); if (!$project) throw new NotFoundHttpException('Project not found');
        SurveyAssignmentService::unassign($project); return ['success' => true];
    }

    /**
     * Server-side write guard: read-only roles must not be able to modify or
     * delete projects even if they bypass the UI.
     */
    public function actionCreate()
    {
        $body = Yii::$app->request->getBodyParams();
        $leadId = !empty($body['lead_id']) ? (int)$body['lead_id'] : null;
        $lead = $leadId ? Lead::findOne($leadId) : null;
        if ($lead) {
            $body['lead_id'] = (int)$lead->id;
        } else {
            unset($body['lead_id']);
            $leadId = null;
        }

        $model = new Project();
        $model->load($body, '');
        if (!$model->save()) {
            Yii::$app->response->statusCode = 422;
            return ['errors' => $model->errors];
        }

        // Link the lead → project, if provided.
        if ($lead) {
            $lead->project_id = (int)$model->id;
            if ($model->object_id && empty($lead->object_id)) {
                $lead->object_id = (int)$model->object_id;
            }
            if ($lead->status === 'new' || empty($lead->status)) {
                $lead->status = 'called';
            }
            $lead->save(false);
        }

        Yii::$app->response->statusCode = 201;
        return $model;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = Project::find();

        $expand = Yii::$app->request->get('expand');
        $column = Yii::$app->request->get('column');
        if ($column) {
            $query->andWhere(['column' => $column]);
        }
        $priority = Yii::$app->request->get('priority');
        if ($priority) {
            $query->andWhere(['priority' => $priority]);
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
            'sort' => ['defaultOrder' => ['updated_at' => SORT_DESC]],
            'pagination' => ['pageSize' => 200],
        ]);
    }
}
