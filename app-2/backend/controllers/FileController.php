<?php

namespace backend\controllers;

use backend\models\File;
use backend\models\MaintenanceVisit;
use backend\models\Employee;
use backend\services\AuthenticationService;
use backend\services\AuthorizationService;
use backend\services\ContractFilePairService;
use backend\models\Task;
use backend\services\ProjectStorageService;
use Yii;
use yii\web\UploadedFile;

class FileController extends BaseApiController
{
    public $modelClass = File::class;

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['create']); // custom create for file upload
        unset($actions['delete']); // delete storage object before deleting metadata
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function checkAccess($action, $model = null, $params = [])
    {
        if ($model instanceof File && $model->task_id) {
            $task = Task::findOne($model->task_id);
            if (!$task) {
                throw new \yii\web\NotFoundHttpException('Task not found');
            }
            AuthorizationService::requireTaskAccess($task, Yii::$app->params['currentUser']);
        }
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = File::find();
        if (!in_array(Yii::$app->params['currentUserRole'], AuthorizationService::FINANCE, true)) {
            $employeeId = (int) Yii::$app->params['currentUser']->employee?->id;
            $otherAssignments = Task::find()->select('id')
                ->where(['>', 'project_id', Task::MONTHLY_PROJECT_OFFSET])
                ->andWhere(['>', 'assignee_employee_id', 0])
                ->andWhere(['<>', 'assignee_employee_id', $employeeId]);
            $query->andWhere(['or', ['task_id' => null], ['not in', 'task_id', $otherAssignments]]);
        }
        $projectId = Yii::$app->request->get('project_id');
        if ($projectId) {
            $query->andWhere(['project_id' => $projectId]);
        }
        $taskId = Yii::$app->request->get('task_id');
        if ($taskId) {
            if (!ctype_digit((string) $taskId)) {
                throw new \yii\web\BadRequestHttpException('task_id must be numeric');
            }
            $query->andWhere(['task_id' => (int) $taskId]);
        }
        $entityType = Yii::$app->request->get('entity_type');
        $entityId = Yii::$app->request->get('entity_id');
        if ($entityType && $entityId) {
            $query->andWhere(['entity_type' => $entityType, 'entity_id' => $entityId]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['created_at' => SORT_DESC, 'id' => SORT_DESC]],
            'pagination' => ['pageSize' => 100],
        ]);
    }

    public function actionCreate(): File
    {
        $entityType = Yii::$app->request->post('entity_type', 'project');
        $category = Yii::$app->request->post('category');
        $taskIdValue = Yii::$app->request->post('task_id');
        $hasTaskTarget = $entityType === 'task' || ($taskIdValue !== null && $taskIdValue !== '');
        $user = AuthorizationService::requireFileUpload(
            is_string($entityType) ? $entityType : '',
            is_string($category) ? $category : null,
            Yii::$app->params['currentUser'] ?? null,
            $hasTaskTarget,
        );
        $file = UploadedFile::getInstanceByName('file');
        if (!$file) {
            throw new \yii\web\BadRequestHttpException('No file uploaded');
        }

        $model = new File();
        $model->entity_type = Yii::$app->request->post('entity_type', 'project');
        $model->entity_id = (int) Yii::$app->request->post('entity_id');
        $model->project_id = Yii::$app->request->post('project_id') ? (int) Yii::$app->request->post('project_id') : null;
        $model->task_id = Yii::$app->request->post('task_id') ? (int) Yii::$app->request->post('task_id') : null;
        if ($model->entity_type === 'task' && !$model->task_id) {
            $model->task_id = $model->entity_id;
        }
        if ($model->task_id !== null) {
            $task = Task::findOne($model->task_id);
            if (!$task) {
                throw new \yii\web\NotFoundHttpException('Task not found');
            }
            if ($model->project_id !== null && (int) $task->project_id !== (int) $model->project_id) {
                throw new \yii\web\ForbiddenHttpException('Task does not belong to project');
            }
            AuthorizationService::requireTaskAccess($task, Yii::$app->params['currentUser']);
            // Monthly tasks use a virtual project ID. Only task_id is a real foreign key here.
            $model->project_id = $task->project_id > Task::MONTHLY_PROJECT_OFFSET ? null : (int) $task->project_id;
            $model->entity_type = 'task';
            $model->entity_id = (int) $task->id;
        }
        $model->category = Yii::$app->request->post('category');
        $model->original_name = $file->name;
        $model->mime_type = $file->type;
        $model->size = $file->size;
        $uploader = Employee::findOne(['user_id' => $user->id]);
        $model->uploaded_by_employee_id = $uploader?->id;

        $storageObjectId = null;
        $localPath = null;
        if (ProjectStorageService::isConfigured()) {
            try {
                $storageObjectId = ProjectStorageService::uploadFile($file->tempName, $file->name, $file->type);
                $model->path = ProjectStorageService::pathForObject($storageObjectId);
            } catch (\Throwable $error) {
                throw new \yii\web\ServerErrorHttpException('Failed to save uploaded file to project storage');
            }
        } else {
            $uploadDir = Yii::getAlias('@app/web/uploads');
            if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
                throw new \yii\web\ServerErrorHttpException('Failed to create upload directory');
            }

            $fileName = uniqid('', true) . '_' . basename($file->name);
            $localPath = $uploadDir . '/' . $fileName;
            if (!$file->saveAs($localPath)) {
                throw new \yii\web\ServerErrorHttpException('Failed to save uploaded file');
            }
            $model->path = '/uploads/' . $fileName;
        }

        if (!$model->save()) {
            if ($storageObjectId) {
                try {
                    ProjectStorageService::deleteObject($storageObjectId);
                } catch (\Throwable $ignored) {
                    Yii::warning('Failed to clean up an orphaned project storage object', __METHOD__);
                }
            }
            if ($localPath) {
                @unlink($localPath);
            }
            throw new \yii\web\ServerErrorHttpException('Failed to save file record: ' . implode(', ', $model->getFirstErrors()));
        }

        $this->stampMaintenanceVisitFileChange($model, $uploader);

        Yii::$app->response->statusCode = 201;
        return $model;
    }

    /** Save a contract PDF and DOCX as one idempotent server-side operation. */
    public function actionCreateContractPair(): array
    {
        $requestId = (string) Yii::$app->request->post('request_id', '');
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $requestId)) {
            throw new \yii\web\BadRequestHttpException('A valid request_id is required');
        }
        $requestFingerprint = Yii::$app->request->post('request_fingerprint');
        if (!is_string($requestFingerprint) || $requestFingerprint === '' || strlen($requestFingerprint) > 120000) {
            throw new \yii\web\BadRequestHttpException('A valid request_fingerprint is required');
        }

        $entityType = (string) Yii::$app->request->post('entity_type', '');
        $entityIdValue = Yii::$app->request->post('entity_id');
        if (!is_scalar($entityIdValue) || !ctype_digit((string) $entityIdValue) || (int) $entityIdValue < 1) {
            throw new \yii\web\BadRequestHttpException('A positive entity_id is required');
        }
        $entityId = (int) $entityIdValue;
        $projectIdValue = Yii::$app->request->post('project_id');
        if ($projectIdValue === null || $projectIdValue === '') {
            $projectId = null;
        } elseif (is_scalar($projectIdValue) && ctype_digit((string) $projectIdValue) && (int) $projectIdValue > 0) {
            $projectId = (int) $projectIdValue;
        } else {
            throw new \yii\web\BadRequestHttpException('project_id must be a positive integer');
        }

        $user = AuthorizationService::requireContractPair(
            $entityType,
            Yii::$app->params['currentUser'] ?? null,
        );
        $pdf = UploadedFile::getInstanceByName('pdf');
        $docx = UploadedFile::getInstanceByName('docx');
        if (!$pdf || !$docx) {
            throw new \yii\web\BadRequestHttpException('Both pdf and docx files are required');
        }

        $employee = Employee::findOne(['user_id' => $user->id]);
        return ContractFilePairService::save(
            $requestId,
            $entityType,
            $entityId,
            $projectId,
            $requestFingerprint,
            $pdf,
            $docx,
            $employee ? (int) $employee->id : null,
        );
    }

    public function actionDelete(int $id): array
    {
        $file = File::findOne($id);
        if (!$file) {
            throw new \yii\web\NotFoundHttpException('File not found');
        }

        $this->checkAccess('delete', $file);
        $objectId = ProjectStorageService::objectIdFromPath($file->path);
        if ($objectId) {
            try {
                ProjectStorageService::deleteObject($objectId);
            } catch (\Throwable $error) {
                throw new \yii\web\ServerErrorHttpException('Failed to delete file from project storage');
            }
        }
        if ($file->delete() === false) {
            throw new \yii\web\ServerErrorHttpException('Failed to delete file record');
        }

        $user = AuthenticationService::currentUser();
        $editor = Employee::findOne(['user_id' => $user->id]);
        $this->stampMaintenanceVisitFileChange($file, $editor);

        Yii::$app->response->statusCode = 204;
        return [];
    }

    private function stampMaintenanceVisitFileChange(File $file, ?Employee $editor): void
    {
        if ($file->entity_type !== 'maintenance_visit') {
            return;
        }

        $visit = MaintenanceVisit::findOne((int) $file->entity_id);
        if (!$visit) {
            return;
        }

        $visit->last_saved_at = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s.uP');
        $visit->last_saved_by_employee_id = $editor?->id;
        if (!$visit->save(false, ['last_saved_at', 'last_saved_by_employee_id', 'updated_at'])) {
            Yii::warning('Could not update the maintenance visit editor after a file change', __METHOD__);
        }
    }

    public function actionProjectPnr(int $project_id): array
    {
        $designerId = (int) Yii::$app->request->get('designer_id');
        return File::find()->alias('f')->innerJoin('{{%task}} t', 't.id = f.task_id')->where(['f.project_id' => $project_id, 't.stage' => 'commissioning', 't.assignee_employee_id' => $designerId, 'f.uploaded_by_employee_id' => $designerId])->orderBy(['f.created_at' => SORT_DESC])->all();
    }

    public function actionMove(int $id): File
    {
        $file = File::findOne($id);
        if (!$file) throw new \yii\web\NotFoundHttpException('File not found');
        $this->checkAccess('move', $file);
        $folderId = Yii::$app->request->post('folder_id');
        if ($folderId !== null && $folderId !== '' && !ctype_digit((string) $folderId)) throw new \yii\web\BadRequestHttpException('folder_id must be numeric or null');
        if ($folderId !== null && $folderId !== '') {
            $folder = \backend\models\DocumentFolder::findOne((int) $folderId);
            if (!$folder || (int) $folder->project_id !== (int) $file->project_id) throw new \yii\web\BadRequestHttpException('Folder does not belong to file project');
            $file->folder_id = (int) $folderId;
        } else $file->folder_id = null;
        if (!$file->save()) throw new \yii\web\ServerErrorHttpException('Failed to move file');
        return $file;
    }
}
