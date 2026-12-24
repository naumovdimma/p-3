<?php

return [
    'id' => 'look-console',
    'basePath' => dirname(__DIR__),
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
                    // CLI server variables can contain credentials from the environment.
                    'logVars' => [],
                    'levels' => ['error', 'warning'],
                ],
            ],
        ],
    ],
];
