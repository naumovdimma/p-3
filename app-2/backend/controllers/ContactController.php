<?php

namespace backend\controllers;

use backend\models\Lead;
use Yii;
use yii\web\Controller;
use yii\web\Response;

class ContactController extends Controller
{
    public $enableCsrfValidation = false;

    public function beforeAction($action): bool
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $origin = Yii::$app->request->headers->get('Origin');
        $allowedOrigins = Yii::$app->params['corsAllowedOrigins'] ?? [];
        if ($origin !== null && in_array($origin, $allowedOrigins, true)) {
            Yii::$app->response->headers->set('Access-Control-Allow-Origin', $origin);
            Yii::$app->response->headers->set('Vary', 'Origin');
        }
        Yii::$app->response->headers->set('Access-Control-Allow-Methods', 'GET, OPTIONS');
        Yii::$app->response->headers->set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

        return parent::beforeAction($action);
    }

    public function actionSearch(): array
    {
        $q = Yii::$app->request->get('q', '');
        if (mb_strlen($q) < 2) {
            return [];
        }

        return Lead::find()
            ->where(['or',
                ['like', 'name', $q],
                ['like', 'inn', $q],
                ['like', 'phone', $q],
            ])
            ->limit(10)
            ->asArray()
            ->all();
    }
}
