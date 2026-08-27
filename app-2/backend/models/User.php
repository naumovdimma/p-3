<?php

namespace backend\models;

use Yii;
use yii\db\ActiveRecord;
use yii\web\IdentityInterface;

class User extends ActiveRecord implements IdentityInterface
{
    public $password; // virtual field for create/update

    public static function tableName(): string
    {
        return '{{%user}}';
    }

    public function rules(): array
    {
        return [
            [['username'], 'required'],
            ['username', 'string', 'max' => 255],
            ['username', 'unique'],
            ['email', 'string', 'max' => 255],
            ['email', 'email'],
            ['email', 'unique'],
            ['status', 'integer'],
            ['status', 'default', 'value' => 10],
            ['password', 'string', 'min' => 4],
            ['password', 'required', 'on' => 'create'],
        ];
    }

    public function fields(): array
    {
        return [
            'id',
            'username',
            'email',
            'status',
            'created_at',
            'updated_at',
        ];
    }

    public function extraFields(): array
    {
        return ['employee'];
    }

    public function getEmployee()
    {
        return $this->hasOne(Employee::class, ['user_id' => 'id']);
    }

    // ── IdentityInterface ──

    public static function findIdentity($id)
    {
        return static::findOne(['id' => $id, 'status' => 10]);
    }

    public static function findIdentityByAccessToken($token, $type = null)
    {
        // JWT-based — handled externally
        return null;
    }

    public static function findByUsername(string $username): ?self
    {
        return static::findOne(['username' => $username, 'status' => 10]);
    }

    public function getId()
    {
        return $this->getPrimaryKey();
    }

    public function getAuthKey()
    {
        return $this->auth_key;
    }

    public function validateAuthKey($authKey)
    {
        return $this->getAuthKey() === $authKey;
    }

    public function setPassword(string $password): void
    {
        $this->password_hash = Yii::$app->security->generatePasswordHash($password);
    }

    public function validatePassword(string $password): bool
    {
        return Yii::$app->security->validatePassword($password, $this->password_hash);
    }

    public function generateAuthKey(): void
    {
        $this->auth_key = Yii::$app->security->generateRandomString();
    }

    public function beforeSave($insert): bool
    {
        if (!parent::beforeSave($insert)) {
            return false;
        }

        if ($this->password) {
            $this->setPassword($this->password);
        }

        if ($insert) {
            $this->generateAuthKey();
            $this->created_at = time();
        }
        $this->updated_at = time();

        return true;
    }
}