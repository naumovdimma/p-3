<?php

namespace backend\controllers;

use backend\services\MaintenanceIntegrationService;
use backend\services\MaintenanceContactIntegrationService;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\Controller;
use yii\web\NotFoundHttpException;
use yii\web\HttpException;
use yii\web\UnauthorizedHttpException;
use yii\web\UploadedFile;

/** Private, server-to-server endpoints for the external maintenance form. */
class MaintenanceIntegrationController extends Controller
{
    public $enableCsrfValidation = false;

    public function beforeAction($action): bool
    {
        if (!parent::beforeAction($action)) {
            return false;
        }

        Yii::$app->response->headers->set('Cache-Control', 'no-store');
        $configuredToken = trim((string) getenv('MAINTENANCE_INTEGRATION_BEARER_TOKEN'));
        if (strlen($configuredToken) < 32) {
            throw new HttpException(503, 'Интеграция ТО не настроена');
        }

        $authorization = (string) Yii::$app->request->headers->get('Authorization', '');
        Yii::$app->request->headers->remove('Authorization');
        unset($_SERVER['HTTP_AUTHORIZATION'], $_SERVER['REDIRECT_HTTP_AUTHORIZATION']);
        if (!preg_match('/^Bearer\s+(.+)$/i', $authorization, $matches)
            || !hash_equals($configuredToken, trim($matches[1]))) {
            Yii::$app->response->headers->set('WWW-Authenticate', 'Bearer');
            throw new UnauthorizedHttpException('Требуется серверный ключ интеграции');
        }

        return true;
    }

    /** GET /api/integrations/v1/maintenance/employees */
    public function actionEmployees(): array
    {
        return MaintenanceIntegrationService::employees();
    }

    /** GET /api/integrations/v1/maintenance/objects?q=... */
    public function actionObjects(): array
    {
        $request = Yii::$app->request;
        $limitRaw = $request->get('limit', 30);
        $offsetRaw = $request->get('offset', 0);
        if (!ctype_digit((string) $limitRaw) || !ctype_digit((string) $offsetRaw)) {
            throw new BadRequestHttpException('limit и offset должны быть целыми неотрицательными числами');
        }

        $responsibleId = null;
        $responsibleRaw = $request->get('responsible_employee_id');
        if ($responsibleRaw !== null && $responsibleRaw !== '') {
            if (!ctype_digit((string) $responsibleRaw) || (int) $responsibleRaw < 1) {
                throw new BadRequestHttpException('responsible_employee_id должен быть положительным числом');
            }
            $responsibleId = (int) $responsibleRaw;
        }

        return MaintenanceIntegrationService::searchObjects(
            (string) $request->get('q', ''),
            (int) $limitRaw,
            (int) $offsetRaw,
            $responsibleId
        );
    }

    /** GET /api/integrations/v1/maintenance/objects/{id} */
    public function actionObject(int $objectId): array
    {
        $object = MaintenanceIntegrationService::getObject($objectId);
        if (!$object) {
            throw new NotFoundHttpException('Объект CRM не найден');
        }
        return $object;
    }

    /** POST /api/integrations/v1/maintenance/objects/{id}/updates */
    public function actionSyncObject(int $objectId): array
    {
        [$payload, $files] = $this->readSubmission();
        return MaintenanceIntegrationService::syncObject($objectId, $payload, $files);
    }

    /** PATCH /api/integrations/v1/maintenance/objects/{id}/contacts */
    public function actionUpdateContacts(int $objectId): array
    {
        $contentType = strtolower((string) Yii::$app->request->headers->get('Content-Type', ''));
        if (!str_contains($contentType, 'application/json')) {
            throw new BadRequestHttpException('Для обновления контактов требуется application/json');
        }

        $payload = Yii::$app->request->getBodyParams();
        if (!is_array($payload) || ($payload !== [] && array_is_list($payload))) {
            throw new BadRequestHttpException('Тело запроса должно быть JSON-объектом');
        }

        return MaintenanceContactIntegrationService::update($objectId, $payload);
    }

    /** @return array{0: array<string, mixed>, 1: UploadedFile[]} */
    private function readSubmission(): array
    {
        $request = Yii::$app->request;
        $contentType = strtolower((string) $request->headers->get('Content-Type', ''));
        $payload = null;

        if (str_contains($contentType, 'application/json')) {
            $payload = $request->getBodyParams();
        } else {
            $rawPayload = $request->post('payload');
            if (!is_string($rawPayload) || $rawPayload === '') {
                throw new BadRequestHttpException('Передайте JSON анкеты в поле multipart payload');
            }
            $payload = json_decode($rawPayload, true);
            if (json_last_error() !== JSON_ERROR_NONE) {
                throw new BadRequestHttpException('Поле payload содержит некорректный JSON');
            }
        }

        if (!is_array($payload) || ($payload !== [] && array_is_list($payload))) {
            throw new BadRequestHttpException('Тело запроса должно быть JSON-объектом');
        }

        $files = UploadedFile::getInstancesByName('files');
        if (!$files) {
            $singleFile = UploadedFile::getInstanceByName('file');
            if ($singleFile) {
                throw new BadRequestHttpException('Используйте поле files[] для файлов ТО');
            }
        }

        return [$payload, $files];
    }
}
