<?php
namespace backend\controllers;
use backend\models\LegalEntity;
use yii\data\ActiveDataProvider;
use Yii;

/** The CP constructor must be able to show every directory record, including QA drafts. */
class LegalEntityController extends PublishedCatalogController
{
    public $modelClass = LegalEntity::class;

    public function prepareDataProvider(): ActiveDataProvider
    {
        $query = LegalEntity::find();
        if (($status = Yii::$app->request->get('status')) !== null && $status !== '') {
            $query->andWhere(['status' => $status]);
        }
        return new ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['sort_order' => SORT_ASC, 'id' => SORT_ASC]],
            'pagination' => ['pageSize' => 500],
        ]);
    }
}
