<?php

return [
    'id' => 'look-console',
    'basePath' => dirname(__DIR__),
    'runtimePath' => '/tmp/look-console-runtime',
    'controllerNamespace' => 'console\controllers',
    'bootstrap' => ['log'],
    'controllerMap' => [
        'migrate' => [
            'class' => yii\console\controllers\MigrateController::class,
            'migrationPath' => '@app/migrations/app',
        ],
        'monthly-tick' => [
            'class' => \console\controllers\MonthlyTickController::class,
        ],
    ],
    'components' => [
        'db' => require dirname(__DIR__, 2) . '/config/database.php',
        'log' => [
            'targets' => [
                [
                    'class' => yii\log\FileTarget::class,
                    'levels' => ['error', 'warning'],
                ],
            ],
        ],
    ],
];
