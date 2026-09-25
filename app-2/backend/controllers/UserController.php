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
                'phone' => $emp ? $emp->phone : null,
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
            $employee->phone = $body['phone'] ?? null;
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
            if (isset($body['phone'])) $employee->phone = $body['phone'];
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
}
