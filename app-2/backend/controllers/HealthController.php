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
        Yii::$app->response->headers->set('Cache-Control', 'no-store');

        $origin = Yii::$app->request->headers->get('Origin');
        $allowedOrigins = Yii::$app->params['corsAllowedOrigins'] ?? [];

        if ($origin !== null && in_array($origin, $allowedOrigins, true)) {
            Yii::$app->response->headers->set('Access-Control-Allow-Origin', $origin);
            Yii::$app->response->headers->set('Vary', 'Origin');
        }

        Yii::$app->response->headers->set('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
        Yii::$app->response->headers->set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

        return parent::beforeAction($action);
    }

    public function actionLive(): array
    {
        return [
            'ok' => true,
            'service' => 'look-backend',
            'timestamp' => gmdate(DATE_ATOM),
        ];
    }

    public function actionIndex(): array
    {
        try {
            $ready = (int) Yii::$app->db->createCommand('SELECT 1')->queryScalar() === 1;
        } catch (\Throwable) {
            // This endpoint is public. Do not return driver errors or connection details.
            $ready = false;
        }

        Yii::$app->response->statusCode = $ready ? 200 : 503;
        return [
            'ok' => $ready,
            'service' => 'look-backend',
            'db' => $ready ? 'up' : 'down',
            'timestamp' => gmdate(DATE_ATOM),
        ];
    }

    public function actionOptions(): Response
    {
        Yii::$app->response->statusCode = 204;

        return Yii::$app->response;
    }
}
