<?php

namespace backend\controllers;

use backend\services\AuthorizationService;
use backend\services\BtiDraftJobs;
use backend\services\BtiDraftService;
use backend\services\BtiReviewService;
use InvalidArgumentException;
use RuntimeException;
use Throwable;
use Yii;
use yii\web\Controller;
use yii\web\HttpException;
use yii\web\Response;

class BtiDraftController extends Controller
{
    public $enableCsrfValidation = false;

    private const FRIENDLY = 'Агент не смог подготовить черновик. Повторите попытку или выберите более чёткий скан.';

    /**
     * Validate the payload synchronously, remember it, and answer with a job
     * id. The recognition itself runs in actionRun because the preview proxy
     * closes long-lived requests.
     */
    public function actionGenerate(): Response
    {
        AuthorizationService::require($this->id, $this->action->id);
        $input = Yii::$app->request->getBodyParams();
        $service = ($input['kind'] ?? null) === 'review' ? new BtiReviewService() : new BtiDraftService();
        try {
            $service->prepare($input);
        } catch (InvalidArgumentException $exception) {
            throw new HttpException(422, $exception->getMessage());
        } catch (RuntimeException $exception) {
            if ($exception->getCode() === 503) {
                throw new HttpException(503, $exception->getMessage());
            }
            Yii::warning($exception->getMessage(), __METHOD__);
            throw new HttpException(502, self::FRIENDLY);
        }

        $user = AuthorizationService::currentUser();
        $jobs = new BtiDraftJobs();
        $id = $jobs->create($input, (int) $user->id);
        Yii::$app->response->statusCode = 202;
        return $this->asJson(['id' => $id]);
    }

    /**
     * Worker endpoint. The browser starts it without waiting for the answer;
     * ignore_user_abort keeps the Gateway call running after the proxy drops
     * the idle connection. Results are published through actionStatus.
     */
    public function actionRun(string $id = ''): Response
    {
        AuthorizationService::require($this->id, $this->action->id);
        ignore_user_abort(true);
        @set_time_limit(0);

        $user = AuthorizationService::currentUser();
        $jobs = new BtiDraftJobs();
        $input = $jobs->claim($id, (int) $user->id);
        if ($input === null) {
            throw new HttpException(409, 'Задача распознавания уже выполняется.');
        }

        try {
            $service = ($input['kind'] ?? null) === 'review' ? new BtiReviewService() : new BtiDraftService();
            $jobs->complete($id, $service->generate($input));
        } catch (RuntimeException $exception) {
            Yii::warning($exception->getMessage(), __METHOD__);
            $jobs->fail($id, $exception->getCode() === 503 ? 503 : 502, $exception->getCode() === 503
                ? $exception->getMessage()
                : self::FRIENDLY);
        } catch (Throwable $exception) {
            Yii::error($exception, __METHOD__);
            $jobs->fail($id, 502, self::FRIENDLY);
        }
        return $this->asJson(['status' => 'finished']);
    }

    public function actionStatus(string $id = ''): Response
    {
        AuthorizationService::require($this->id, $this->action->id);
        $user = AuthorizationService::currentUser();
        $status = (new BtiDraftJobs())->status($id, (int) $user->id);
        if ($status === null) {
            throw new HttpException(404, 'Задача распознавания не найдена.');
        }
        if (($status['status'] ?? '') === 'error') {
            Yii::warning((string) ($status['message'] ?? ''), __METHOD__);
        }
        return $this->asJson($status);
    }
}
