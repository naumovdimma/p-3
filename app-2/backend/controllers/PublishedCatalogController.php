<?php

namespace backend\controllers;

use backend\services\AuthorizationService;
use Yii;

/** Shared REST policy for status-based reference catalogs. */
abstract class PublishedCatalogController extends BaseApiController
{
    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = $this->modelClass::find();
        $role = Yii::$app->params['currentUserRole'] ?? null;
        if (!in_array($role, AuthorizationService::CATALOG_MANAGERS, true)) {
            $query->andWhere(['status' => 'published']);
        } elseif (($status = Yii::$app->request->get('status'))) {
            $query->andWhere(['status' => $status]);
        }
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            // Newest row wins when old clients have left duplicate templates.
            'sort' => ['defaultOrder' => ['updated_at' => SORT_DESC, 'id' => SORT_DESC]],
            'pagination' => ['pageSize' => 500],
        ]);
    }
}
