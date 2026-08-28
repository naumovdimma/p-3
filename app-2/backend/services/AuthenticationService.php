<?php

namespace backend\services;

use backend\models\User;
use Yii;
use yii\web\UnauthorizedHttpException;

/** Resolves the stateless Bearer credential used by every protected API. */
final class AuthenticationService
{
    public static function currentUser(): User
    {
        $header = Yii::$app->request->headers->get('Authorization', '');
        if (!preg_match('/^Bearer\s+(.+)$/', $header, $matches)) {
            throw new UnauthorizedHttpException('Требуется авторизация');
        }

        $parts = explode('.', $matches[1]);
        if (count($parts) !== 2) {
            throw new UnauthorizedHttpException('Неверный токен');
        }

        [$payload, $signature] = $parts;
        $secret = getenv('JWT_SECRET') ?: 'look-default-jwt-secret';
        $expected = hash_hmac('sha256', $payload, $secret);
        if (!hash_equals($expected, $signature)) {
            throw new UnauthorizedHttpException('Неверный токен');
        }

        $decodedPayload = base64_decode($payload, true);
        $data = $decodedPayload === false ? null : json_decode($decodedPayload, true);
        if (!is_array($data) || ($data['exp'] ?? 0) < time()) {
            throw new UnauthorizedHttpException('Токен истёк');
        }

        $user = User::findOne([
            'id' => $data['id'] ?? null,
            'auth_key' => $data['key'] ?? null,
            'status' => 10,
        ]);
        if (!$user) {
            throw new UnauthorizedHttpException('Пользователь не найден');
        }

        return $user;
    }
}
