<?php

namespace backend\controllers;

use Yii;
use yii\web\Controller;
use yii\web\Response;

class HealthController extends Controller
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

        Yii::$app->response->headers->set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        Yii::$app->response->headers->set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

        return parent::beforeAction($action);
    }

    public function actionIndex(): array
    {
        $db = 'down';

        try {
            Yii::$app->db->createCommand('SELECT 1')->queryScalar();
            $db = 'up';
        } catch (\Throwable) {
            $db = 'down';
        }

        return [
            'ok' => true,
            'service' => 'look-backend',
            'db' => $db,
            'timestamp' => gmdate(DATE_ATOM),
        ];
    }

    public function actionOptions(): Response
    {
        Yii::$app->response->statusCode = 204;

        return Yii::$app->response;
    }
}
