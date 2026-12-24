<?php

// Verify the actual Yii export path in memory. No log files or DB access.
require __DIR__ . '/../vendor/autoload.php';
require __DIR__ . '/../vendor/yiisoft/yii2/Yii.php';

use yii\log\Logger;
use yii\log\Target;

putenv('DATABASE_URL=postgresql://test@127.0.0.1:1/unreachable');
$_SERVER = ['SAMPLE_KEY' => 'fake-environment-value'];
$_POST = ['password' => 'fake-form-value'];
$_COOKIE = ['session' => 'fake-cookie-value'];
foreach (['backend', 'console'] as $app) {
    $config = require __DIR__ . "/../$app/config/look.php";
    foreach ($config['components']['log']['targets'] as $settings) {
        $probe = new class extends Target {
            public array $exported = [];

            public function export(): void
            {
                $this->exported = $this->messages;
            }
        };
        $probe->logVars = $settings['logVars'] ?? $probe->logVars;
        $probe->setLevels($settings['levels']);
        $warning = ['test warning', Logger::LEVEL_WARNING, 'test', microtime(true), [], 0];
        $probe->collect([$warning], true);
        if ($probe->exported !== [$warning]) {
            throw new RuntimeException("$app should keep warnings without appending context");
        }
    }
    echo "PASS $app log context\n";
}
