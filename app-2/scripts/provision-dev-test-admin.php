<?php

declare(strict_types=1);

/**
 * Create the isolated browser-QA administrator in a development database.
 *
 * This command deliberately refuses to run unless APP_ENV=development (or
 * YII_ENV=dev) is explicitly supplied. Credentials are written with mode 0600
 * below runtime/, which is ignored by Git.
 */

if (getenv('APP_ENV') !== 'development' && getenv('YII_ENV') !== 'dev') {
    fwrite(STDERR, "Refusing to provision outside a development environment. Set APP_ENV=development.\n");
    exit(1);
}

require dirname(__DIR__) . '/vendor/autoload.php';
require dirname(__DIR__) . '/vendor/yiisoft/yii2/Yii.php';

$config = require dirname(__DIR__) . '/console/config/look.php';
$application = new yii\console\Application($config);

$credentialsPath = dirname(__DIR__) . '/runtime/dev-test-admin-credentials.json';
$runtimeDirectory = dirname($credentialsPath);
if (!is_dir($runtimeDirectory) && !mkdir($runtimeDirectory, 0700, true) && !is_dir($runtimeDirectory)) {
    throw new RuntimeException('Unable to create the development runtime directory.');
}

$credentials = is_file($credentialsPath)
    ? json_decode((string) file_get_contents($credentialsPath), true, 512, JSON_THROW_ON_ERROR)
    : null;

if (!is_array($credentials) || !isset($credentials['username'], $credentials['password'])) {
    $credentials = [
        'username' => 'qa_admin_' . bin2hex(random_bytes(5)),
        'password' => rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '='),
    ];
    file_put_contents(
        $credentialsPath,
        json_encode($credentials, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n",
        LOCK_EX
    );
    chmod($credentialsPath, 0600);
}

$user = backend\models\User::findOne(['username' => $credentials['username']]);
if (!$user) {
    $user = new backend\models\User([
        'username' => $credentials['username'],
        'email' => $credentials['username'] . '@invalid.test',
        'status' => 10,
    ]);
    $user->password = $credentials['password'];
    if (!$user->save()) {
        throw new RuntimeException('Unable to create test administrator: ' . implode('; ', $user->getFirstErrors()));
    }
}

$employee = backend\models\Employee::findOne(['user_id' => $user->id]);
if (!$employee) {
    $employee = new backend\models\Employee([
        'name' => 'Development QA Administrator',
        'primary_role' => 'admin',
        'email' => $credentials['username'] . '@invalid.test',
        'user_id' => $user->id,
    ]);
    if (!$employee->save()) {
        throw new RuntimeException('Unable to link administrator role: ' . implode('; ', $employee->getFirstErrors()));
    }
} elseif ($employee->primary_role !== 'admin') {
    $employee->primary_role = 'admin';
    if (!$employee->save()) {
        throw new RuntimeException('Unable to ensure administrator role: ' . implode('; ', $employee->getFirstErrors()));
    }
}

echo "Development test administrator ready.\n";
echo "Username: {$credentials['username']}\n";
echo "Credentials file: {$credentialsPath}\n";
