<?php

namespace backend\controllers;

use backend\models\File;
use backend\models\Project;
use backend\models\Task;
use backend\services\ProjectStorageService;
use Yii;
use yii\web\UploadedFile;
use backend\models\Employee;
use backend\services\AuthenticationService;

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

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = File::find();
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
            'sort' => ['defaultOrder' => ['created_at' => SORT_DESC]],
            'pagination' => ['pageSize' => 100],
        ]);
    }

    public function actionCreate(): File
    {
        $file = UploadedFile::getInstanceByName('file');
        if (!$file) {
            throw new \yii\web\BadRequestHttpException('No file uploaded');
        }

        $model = new File();
        $model->entity_type = Yii::$app->request->post('entity_type', 'project');
        $model->entity_id = (int) Yii::$app->request->post('entity_id');
        $model->project_id = Yii::$app->request->post('project_id') ? (int) Yii::$app->request->post('project_id') : null;
        $model->task_id = Yii::$app->request->post('task_id') ? (int) Yii::$app->request->post('task_id') : null;
        if ($model->task_id !== null) {
            $task = Task::findOne($model->task_id);
            if (!$task) {
                throw new \yii\web\NotFoundHttpException('Task not found');
            }
            if ($model->project_id !== null && (int) $task->project_id !== (int) $model->project_id) {
                throw new \yii\web\ForbiddenHttpException('Task does not belong to project');
            }
            $model->project_id = (int) $task->project_id;
            $model->entity_type = 'task';
            $model->entity_id = (int) $task->id;
        }
        $model->category = Yii::$app->request->post('category');
        $model->original_name = $file->name;
        $model->mime_type = $file->type;
        $model->size = $file->size;
        $user = AuthenticationService::currentUser();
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

        Yii::$app->response->statusCode = 201;
        return $model;
    }

    /**
     * One-time, idempotent migration for legacy КП files that are still present
     * in the development upload directory. The action is deliberately limited
     * to director/admin and to CP records; it is removed after migration.
     */
    public function actionMigrateStorage(): array
    {
        $role = Yii::$app->params['currentUserRole'] ?? null;
        if (!in_array($role, ['director', 'admin'], true)) {
            throw new \yii\web\ForbiddenHttpException('Только директор или администратор может перенести файлы КП');
        }
        if (!ProjectStorageService::isConfigured()) {
            throw new \yii\web\ServerErrorHttpException('Project storage is not configured');
        }

        $files = File::find()
            ->where(['or', ['category' => 'cp'], ['like', 'original_name', 'КП_']])
            ->andWhere(['not like', 'path', 'storage://%', false])
            ->orderBy(['id' => SORT_ASC])
            ->all();
        $result = ['considered' => count($files), 'migrated' => 0, 'missing' => [], 'failed' => []];

        foreach ($files as $file) {
            $source = ProjectStorageService::resolveLegacyLocalPath($file->path);
            if (!$source) {
                $result['missing'][] = ['id' => (int) $file->id, 'name' => $file->original_name];
                continue;
            }

            try {
                $objectId = ProjectStorageService::uploadFile($source, $file->original_name, $file->mime_type);
                if ($file->updateAttributes(['path' => ProjectStorageService::pathForObject($objectId)]) !== 1) {
                    ProjectStorageService::deleteObject($objectId);
                    $result['failed'][] = ['id' => (int) $file->id, 'name' => $file->original_name];
                    continue;
                }
                $result['migrated']++;
            } catch (\Throwable $error) {
                $result['failed'][] = ['id' => (int) $file->id, 'name' => $file->original_name];
            }
        }

        return $result;
    }

    public function actionDelete(int $id): array
    {
        $file = File::findOne($id);
        if (!$file) {
            throw new \yii\web\NotFoundHttpException('File not found');
        }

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

        Yii::$app->response->statusCode = 204;
        return [];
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
