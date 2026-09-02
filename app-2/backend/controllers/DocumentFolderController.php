<?php
namespace backend\controllers;
use backend\models\DocumentFolder;
use backend\models\Project;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\NotFoundHttpException;
class DocumentFolderController extends BaseApiController
{
    public $modelClass = DocumentFolder::class;
    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        unset($actions['create']);
        return $actions;
    }
    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $id = Yii::$app->request->get('project_id');
        if (!$id || !ctype_digit((string) $id)) {
            throw new BadRequestHttpException('project_id must be numeric');
        }
        return new \yii\data\ActiveDataProvider([
            'query' => DocumentFolder::find()->where(['project_id' => (int) $id])->orderBy(['created_at' => SORT_ASC, 'id' => SORT_ASC]),
            'pagination' => false,
        ]);
    }
    public function actionCreate(): DocumentFolder
    {
        $body = Yii::$app->request->getBodyParams();
        $projectId = (int) ($body['project_id'] ?? 0);
        if (!Project::find()->where(['id' => $projectId])->exists()) {
            throw new NotFoundHttpException('Project not found');
        }
        $folder = new DocumentFolder([
            'project_id' => $projectId,
            'name' => trim((string) ($body['name'] ?? '')),
        ]);
        if (!$folder->validate() || !$folder->save()) {
            throw new BadRequestHttpException('Folder name is invalid or already exists');
        }
        Yii::$app->response->statusCode = 201;
        return $folder;
    }
}
