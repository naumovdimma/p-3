<?php

namespace backend\controllers;

use backend\models\User;
use backend\models\Employee;
use Yii;
use yii\rest\Controller;
use yii\web\Response;
use yii\web\BadRequestHttpException;
use yii\web\UnauthorizedHttpException;

class AuthController extends Controller
{
    public $enableCsrfValidation = false;

    public function behaviors(): array
    {
        $behaviors = parent::behaviors();
        unset($behaviors['authenticator']);
        unset($behaviors['rateLimiter']);

        $behaviors['corsFilter'] = [
            'class' => \yii\filters\Cors::class,
            'cors' => [
                'Origin' => Yii::$app->params['corsAllowedOrigins'] ?? ['*'],
                'Access-Control-Request-Method' => ['GET', 'POST', 'OPTIONS'],
                'Access-Control-Request-Headers' => ['*'],
                'Access-Control-Allow-Credentials' => true,
                'Access-Control-Max-Age' => 86400,
            ],
        ];

        $behaviors['contentNegotiator'] = [
            'class' => \yii\filters\ContentNegotiator::class,
            'formats' => [
                'application/json' => Response::FORMAT_JSON,
            ],
        ];

        return $behaviors;
    }

    /**
     * POST /api/auth/login
     * Body: { "username": "...", "password": "..." }
     */
    public function actionLogin()
    {
        $body = Yii::$app->request->getBodyParams();
        $username = $body['username'] ?? '';
        $password = $body['password'] ?? '';

        if (!$username || !$password) {
            throw new BadRequestHttpException('Username and password are required');
        }

        $user = User::findByUsername($username);
        if (!$user || !$user->validatePassword($password)) {
            throw new UnauthorizedHttpException('Неверный логин или пароль');
        }

        // Generate a simple token (auth_key based)
        $token = $this->generateToken($user);

        // Find linked employee to get role
        $employee = Employee::findOne(['user_id' => $user->id]);

        return [
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'username' => $user->username,
                'email' => $user->email,
                'name' => $employee ? $employee->name : $user->username,
                'role' => $employee ? $employee->primary_role : null,
                'employee_id' => $employee ? $employee->id : null,
            ],
        ];
    }

    /**
     * GET /api/auth/me
     * Header: Authorization: Bearer <token>
     */
    public function actionMe()
    {
        $user = $this->authenticateByToken();

        $employee = Employee::findOne(['user_id' => $user->id]);

        return [
            'user' => [
                'id' => $user->id,
                'username' => $user->username,
                'email' => $user->email,
                'name' => $employee ? $employee->name : $user->username,
                'role' => $employee ? $employee->primary_role : null,
                'employee_id' => $employee ? $employee->id : null,
            ],
        ];
    }

    /**
     * POST /api/auth/change-password
     * Body: { "old_password": "...", "new_password": "..." }
     */
    public function actionChangePassword()
    {
        $user = $this->authenticateByToken();
        $body = Yii::$app->request->getBodyParams();

        $oldPassword = $body['old_password'] ?? '';
        $newPassword = $body['new_password'] ?? '';

        if (!$oldPassword || !$newPassword) {
            throw new BadRequestHttpException('old_password and new_password are required');
        }

        if (!$user->validatePassword($oldPassword)) {
            throw new BadRequestHttpException('Текущий пароль неверный');
        }

        if (strlen($newPassword) < 4) {
            throw new BadRequestHttpException('Новый пароль должен быть минимум 4 символа');
        }

        $user->password = $newPassword;
        if (!$user->save()) {
            throw new BadRequestHttpException('Ошибка сохранения: ' . implode(', ', $user->getFirstErrors()));
        }

        return ['success' => true];
    }

    private function generateToken(User $user): string
    {
        $payload = base64_encode(json_encode([
            'id' => $user->id,
            'key' => $user->auth_key,
            'exp' => time() + 86400 * 30, // 30 days
        ]));
        $secret = getenv('JWT_SECRET') ?: 'look-default-jwt-secret';
        $signature = hash_hmac('sha256', $payload, $secret);
        return $payload . '.' . $signature;
    }

    public static function authenticateByToken(): User
    {
        $authHeader = Yii::$app->request->headers->get('Authorization', '');
        if (!preg_match('/^Bearer\s+(.+)$/', $authHeader, $m)) {
            throw new UnauthorizedHttpException('Требуется авторизация');
        }
        $token = $m[1];
        $parts = explode('.', $token);
        if (count($parts) !== 2) {
            throw new UnauthorizedHttpException('Неверный токен');
        }

        [$payload, $signature] = $parts;
        $secret = getenv('JWT_SECRET') ?: 'look-default-jwt-secret';
        if (!hash_equals(hash_hmac('sha256', $payload, $secret), $signature)) {
            throw new UnauthorizedHttpException('Неверный токен');
        }

        $data = json_decode(base64_decode($payload), true);
        if (!$data || ($data['exp'] ?? 0) < time()) {
            throw new UnauthorizedHttpException('Токен истёк');
        }

        $user = User::findOne(['id' => $data['id'], 'auth_key' => $data['key'], 'status' => 10]);
        if (!$user) {
            throw new UnauthorizedHttpException('Пользователь не найден');
        }

        return $user;
    }
}