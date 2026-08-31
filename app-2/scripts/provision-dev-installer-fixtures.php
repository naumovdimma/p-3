<?php

declare(strict_types=1);

/** Idempotent development-only fixture for installer workflow browser checks. */
if (getenv('APP_ENV') !== 'development' && getenv('YII_ENV') !== 'dev') {
    fwrite(STDERR, "Refusing to provision outside a development environment. Set APP_ENV=development.\n");
    exit(1);
}

require dirname(__DIR__) . '/vendor/autoload.php';
require dirname(__DIR__) . '/vendor/yiisoft/yii2/Yii.php';
$application = new yii\console\Application(require dirname(__DIR__) . '/console/config/look.php');
$path = dirname(__DIR__) . '/runtime/dev-installer-fixtures.json';
$existing = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
if (!is_array($existing)) $existing = [];

function ensureFixtureUser(string $key, string $name, string $role, ?int $employeeId = null): void
{
    global $existing, $path;
    $record = $existing[$key] ?? ['username' => 'qa_' . $key . '_' . bin2hex(random_bytes(4)), 'password' => rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=')];
    $user = backend\models\User::findOne(['username' => $record['username']]);
    if (!$user) {
        $user = new backend\models\User(['username' => $record['username'], 'email' => $record['username'] . '@invalid.test', 'status' => 10]);
        $user->password = $record['password'];
        if (!$user->save()) throw new RuntimeException('Unable to create fixture user');
    }
    $employee = $employeeId ? backend\models\Employee::findOne($employeeId) : backend\models\Employee::findOne(['user_id' => $user->id]);
    if (!$employee) $employee = new backend\models\Employee(['name' => $name, 'primary_role' => $role]);
    $employee->name = $name;
    $employee->primary_role = $role;
    $employee->user_id = $user->id;
    $employee->email = $record['username'] . '@invalid.test';
    if (!$employee->save()) throw new RuntimeException('Unable to link fixture employee');
    $existing[$key] = ['username' => $record['username'], 'password' => $record['password'], 'employee_id' => (int) $employee->id];
    file_put_contents($path, json_encode($existing, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n", LOCK_EX);
    chmod($path, 0600);
}

if (!is_dir(dirname($path))) mkdir(dirname($path), 0700, true);
$chief = backend\models\Employee::find()->where(['primary_role' => 'tech_director'])->orderBy(['id' => SORT_ASC])->one();
ensureFixtureUser('tech_director', 'Development QA Начальник монтажников', 'tech_director', $chief?->id);
ensureFixtureUser('installer', 'Development QA Монтажник', 'installation_team');
echo "Development installer fixtures ready.\n";
