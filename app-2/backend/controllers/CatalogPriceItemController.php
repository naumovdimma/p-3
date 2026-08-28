<?php

namespace backend\controllers;

use backend\models\CatalogPriceItem;
use backend\services\AuthorizationService;
use Yii;

class CatalogPriceItemController extends BaseApiController
{
    public $modelClass = CatalogPriceItem::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = CatalogPriceItem::find();
        $role = Yii::$app->params['currentUserRole'] ?? null;
        // Only the existing managing roles can inspect drafts and archived items.
        if (!in_array($role, AuthorizationService::CATALOG_MANAGERS, true)) {
            $query->andWhere(['status' => 'published']);
        } elseif (($status = Yii::$app->request->get('status'))) {
            $query->andWhere(['status' => $status]);
        }
        if ($category = Yii::$app->request->get('category')) $query->andWhere(['category' => $category]);
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['sort_order' => SORT_ASC, 'id' => SORT_ASC]],
            'pagination' => ['pageSize' => 500],
        ]);
    }
}
