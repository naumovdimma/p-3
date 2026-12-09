<?php

namespace backend\controllers;

use backend\services\AuthorizationService;
use backend\services\BtiDraftService;
use InvalidArgumentException;
use RuntimeException;
use Yii;
use yii\web\Controller;
use yii\web\HttpException;

class BtiDraftController extends Controller
{
    public $enableCsrfValidation = false;

    public function actionGenerate(): array
    {
        AuthorizationService::require($this->id, $this->action->id);
        try {
            return (new BtiDraftService())->generate(Yii::$app->request->getBodyParams());
        } catch (InvalidArgumentException $exception) {
            throw new HttpException(422, $exception->getMessage());
        } catch (RuntimeException $exception) {
            if ($exception->getCode() === 503) {
                throw new HttpException(503, $exception->getMessage());
            }
            Yii::warning($exception->getMessage(), __METHOD__);
            throw new HttpException(502, 'Агент не смог подготовить черновик. Повторите попытку или выберите более чёткий скан.');
        }
    }
}
