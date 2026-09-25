<?php

namespace backend\controllers;

use backend\models\User;
use backend\models\Employee;
use Yii;
use yii\web\Response;
use yii\web\BadRequestHttpException;
use yii\web\NotFoundHttpException;

class UserController extends BaseApiController
{
    public $modelClass = User::class;

    public function actions(): array
    {
        // Disable default CRUD — we implement custom actions with auth
        return [];
    }

    /**
     * GET /api/user — list all users with their employee data
     */
    public function actionIndex()
    {
        AuthController::authenticateByToken();

        $users = User::find()->with('employee')->all();

        return array_map(function (User $u) {
            $emp = $u->employee;
            return [
                'id' => $u->id,
                'username' => $u->username,
                'email' => $u->email,
                'status' => $u->status,
                'name' => $emp ? $emp->name : $u->username,
                'role' => $emp ? $emp->primary_role : null,
                'employee_id' => $emp ? $emp->id : null,
                'phone' => $emp ? $this->normalizeStoredPhone($emp->phone) : null,
                'created_at' => $u->created_at,
            ];
        }, $users);
    }

    /**
     * POST /api/user — create user + employee
     * Body: { username, password, email?, name, role, phone? }
     */
    public function actionCreate()
    {
        AuthController::authenticateByToken();

        $body = Yii::$app->request->getBodyParams();

        $transaction = Yii::$app->db->beginTransaction();
        try {
            // Create user
            $user = new User(['scenario' => 'create']);
            $user->username = $body['username'] ?? '';
            $user->email = $this->normalizeOptionalEmail($body['email'] ?? null);
            $user->password = $body['password'] ?? '';
            $user->status = 10;

            if (!$user->save()) {
                throw new BadRequestHttpException(implode(', ', $user->getFirstErrors()));
            }

            // Create linked employee
            $employee = new Employee();
            $employee->name = $body['name'] ?? $user->username;
            $employee->primary_role = $body['role'] ?? 'head_manager';
            $employee->email = $user->email;
            $employee->phone = $this->normalizeOptionalPhone($body['phone'] ?? null);
            $employee->user_id = $user->id;

            if (!$employee->save()) {
                throw new BadRequestHttpException(implode(', ', $employee->getFirstErrors()));
            }

            $transaction->commit();

            return [
                'id' => $user->id,
                'username' => $user->username,
                'email' => $user->email,
                'name' => $employee->name,
                'role' => $employee->primary_role,
                'employee_id' => $employee->id,
                'phone' => $employee->phone,
            ];
        } catch (\Exception $e) {
            $transaction->rollBack();
            throw $e;
        }
    }

    /**
     * PUT /api/user/{id} — update user + employee
     */
    public function actionUpdate($id)
    {
        AuthController::authenticateByToken();

        $user = User::findOne($id);
        if (!$user) {
            throw new NotFoundHttpException('Пользователь не найден');
        }

        $body = Yii::$app->request->getBodyParams();
        $emailProvided = array_key_exists('email', $body);
        $email = $emailProvided
            ? $this->normalizeOptionalEmail($body['email'])
            : $user->email;
        $phoneProvided = array_key_exists('phone', $body);
        $phone = $phoneProvided
            ? $this->normalizeOptionalPhone($body['phone'])
            : null;

        if (isset($body['username'])) $user->username = $body['username'];
        if ($emailProvided) $user->email = $email;
        if (!empty($body['password'])) $user->password = $body['password'];

        if (!$user->save()) {
            throw new BadRequestHttpException(implode(', ', $user->getFirstErrors()));
        }

        $employee = Employee::findOne(['user_id' => $user->id]);
        if ($employee) {
            if (isset($body['name'])) $employee->name = $body['name'];
            if (isset($body['role'])) $employee->primary_role = $body['role'];
            if ($phoneProvided) $employee->phone = $phone;
            if ($emailProvided) $employee->email = $email;
            $employee->save();
        }

        return [
            'id' => $user->id,
            'username' => $user->username,
            'email' => $user->email,
            'name' => $employee ? $employee->name : $user->username,
            'role' => $employee ? $employee->primary_role : null,
            'employee_id' => $employee ? $employee->id : null,
            'phone' => $employee ? $this->normalizeStoredPhone($employee->phone) : null,
        ];
    }

    /**
     * DELETE /api/user/{id}
     */
    public function actionDelete($id)
    {
        AuthController::authenticateByToken();

        $user = User::findOne($id);
        if (!$user) {
            throw new NotFoundHttpException('Пользователь не найден');
        }

        // Also delete linked employee
        Employee::deleteAll(['user_id' => $user->id]);
        $user->delete();

        Yii::$app->response->statusCode = 204;
        return '';
    }

    private function normalizeOptionalEmail($email): ?string
    {
        if ($email === null) {
            return null;
        }

        $email = trim((string) $email);
        return $email === '' ? null : $email;
    }

    private function normalizeOptionalPhone($phone): ?string
    {
        if ($phone === null || trim((string) $phone) === '') {
            return null;
        }

        $phone = trim((string) $phone);
        $digits = preg_replace('/\D+/', '', $phone);

        if (str_starts_with($phone, '+')) {
            if (strlen($digits) < 8 || strlen($digits) > 15) {
                throw new BadRequestHttpException('Укажите полный номер телефона в международном формате');
            }
            return '+' . $digits;
        }

        if (strlen($digits) === 10) {
            return '+7' . $digits;
        }
        if (strlen($digits) === 11 && ($digits[0] === '7' || $digits[0] === '8')) {
            return '+7' . substr($digits, 1);
        }

        throw new BadRequestHttpException('Укажите полный номер телефона в международном формате');
    }

    /** Normalize legacy phone values for API reads without blocking the user list. */
    private function normalizeStoredPhone(?string $phone): ?string
    {
        if ($phone === null || trim($phone) === '') {
            return null;
        }

        $phone = trim($phone);
        $digits = preg_replace('/\D+/', '', $phone);
        if (str_starts_with($phone, '+') && strlen($digits) >= 8 && strlen($digits) <= 15) {
            return '+' . $digits;
        }
        if (strlen($digits) === 10) {
            return '+7' . $digits;
        }
        if (strlen($digits) === 11 && ($digits[0] === '7' || $digits[0] === '8')) {
            return '+7' . substr($digits, 1);
        }

        return $phone;
    }
}
