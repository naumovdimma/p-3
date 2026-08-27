<?php

namespace backend\controllers;

use Yii;
use yii\rest\ActiveController;
use yii\web\Response;
use backend\services\AuthorizationService;

class BaseApiController extends ActiveController
{
    public $enableCsrfValidation = false;

    public function behaviors(): array
    {
        $behaviors = parent::behaviors();

        // This API is currently stateless and has no identity/session setup yet.
        unset($behaviors['authenticator']);
        unset($behaviors['rateLimiter']);

        // CORS
        $behaviors['corsFilter'] = [
            'class' => \yii\filters\Cors::class,
            'cors' => [
                'Origin' => Yii::$app->params['corsAllowedOrigins'] ?? ['*'],
                'Access-Control-Request-Method' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
                'Access-Control-Request-Headers' => ['*'],
                'Access-Control-Allow-Credentials' => true,
                'Access-Control-Max-Age' => 86400,
            ],
        ];

        // Content negotiation
        $behaviors['contentNegotiator'] = [
            'class' => \yii\filters\ContentNegotiator::class,
            'formats' => [
                'application/json' => Response::FORMAT_JSON,
            ],
        ];

        return $behaviors;
    }

    public function beforeAction($action): bool
    {
        if (!parent::beforeAction($action)) {
            return false;
        }

        // OPTIONS is deliberately unauthenticated so browser preflight keeps working.
        if (Yii::$app->request->isOptions) {
            return true;
        }

        AuthorizationService::require($this->id, $action->id);
        return true;
    }
}
