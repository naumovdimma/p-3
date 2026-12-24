<?php

$corsOrigins = array_values(array_filter(array_map(
    'trim',
    explode(',', getenv('CORS_ALLOWED_ORIGINS') ?: 'http://localhost:5571')
)));

return [
    'id' => 'look-backend',
    'basePath' => dirname(__DIR__),
    'controllerNamespace' => 'backend\controllers',
    'bootstrap' => ['log'],
    'components' => [
        'cache' => [
            'class' => yii\caching\FileCache::class,
            'cachePath' => '/tmp/look-backend-cache',
        ],
        // Amazi supplies DATABASE_URL for managed PostgreSQL; the shared
        // adapter also retains the archive's DB_* fallback for local runs.
        'db' => require dirname(__DIR__, 2) . '/config/database.php',
        'request' => [
            'cookieValidationKey' => getenv('COOKIE_VALIDATION_KEY') ?: 'look-local-cookie-key',
            'parsers' => [
                'application/json' => yii\web\JsonParser::class,
            ],
        ],
        'response' => [
            'format' => yii\web\Response::FORMAT_JSON,
            'charset' => 'UTF-8',
        ],
        'log' => [
            'traceLevel' => 0,
            'targets' => [
                [
                    'class' => yii\log\FileTarget::class,
                    // Skip Yii's automatic dump of request data and server environment.
                    'logVars' => [],
                    'levels' => ['error', 'warning'],
                    'logFile' => '/tmp/look-backend-logs/app.log',
                ],
            ],
        ],
        'errorHandler' => [
            'errorAction' => null,
        ],
        'urlManager' => [
            'enablePrettyUrl' => true,
            'enableStrictParsing' => true,
            'showScriptName' => false,
            'rules' => [
                '' => 'health/live',
                'GET,HEAD health' => 'health/live',
                'OPTIONS api/<path:.*>' => 'health/options',
                'GET,HEAD api/health' => 'health/index',

                // ── Auth ──
                'POST api/auth/login' => 'auth/login',
                'GET api/auth/me' => 'auth/me',
                'POST api/auth/change-password' => 'auth/change-password',

                // ── Chat ──
                'GET    api/chat/conversations'                       => 'chat-conversation/index',
                'POST   api/chat/conversations'                       => 'chat-conversation/create',
                'GET    api/chat/conversations/<id:\d+>'              => 'chat-conversation/view',
                'PATCH  api/chat/conversations/<id:\d+>'              => 'chat-conversation/update',
                'PUT    api/chat/conversations/<id:\d+>'              => 'chat-conversation/update',
                'DELETE api/chat/conversations/<id:\d+>'              => 'chat-conversation/delete',
                'POST   api/chat/conversations/<id:\d+>/read'         => 'chat-conversation/read',
                'GET    api/chat/conversations/<id:\d+>/messages'     => 'chat-message/index',
                'POST   api/chat/conversations/<id:\d+>/messages'     => 'chat-message/create',
                'DELETE api/chat/messages/<id:\d+>'                   => 'chat-message/delete',
                'POST   api/chat/attachments'                         => 'chat-attachment/create',

                // ── Server-to-server maintenance questionnaire integration ──
                'GET api/integrations/v1/maintenance/employees' => 'maintenance-integration/employees',
                'GET api/integrations/v1/maintenance/objects' => 'maintenance-integration/objects',
                'GET api/integrations/v1/maintenance/objects/<objectId:\d+>' => 'maintenance-integration/object',
                'POST api/integrations/v1/maintenance/objects/<objectId:\d+>/updates' => 'maintenance-integration/sync-object',
                'PATCH api/integrations/v1/maintenance/objects/<objectId:\d+>/contacts' => 'maintenance-integration/update-contacts',

                // ── Custom actions ──
                'POST api/project-stage-data/upsert' => 'project-stage-data/upsert',
                'POST api/project-stage-data/bulk-upsert' => 'project-stage-data/bulk-upsert',
                'POST api/project-stage-data/patch' => 'project-stage-data/patch',
                'POST api/questionnaire/upsert' => 'questionnaire/upsert',
                'POST api/stage-deadline/upsert' => 'stage-deadline/upsert',
                'POST api/stage-deadline/clear' => 'stage-deadline/clear',
                'POST api/project/<id:\d+>/assign-installer' => 'project/assign-installer',
                'POST api/project/<id:\d+>/request-installer' => 'project/request-installer',
                'POST api/project/<id:\d+>/request-designer' => 'project/request-designer',
                'POST api/project/<id:\d+>/assign-designer' => 'project/assign-designer',
                'POST api/project/<id:\d+>/unassign-designer' => 'project/unassign-designer',
                'POST api/project/<id:\d+>/request-survey' => 'project/request-survey',
                'POST api/project/<id:\d+>/assign-survey' => 'project/assign-survey',
                'POST api/project/<id:\d+>/unassign-survey' => 'project/unassign-survey',
                'PUT api/task-status-override/upsert' => 'task-status-override/upsert',
                'POST api/task-status-override/upsert' => 'task-status-override/upsert',
                'GET api/task-status-override' => 'task-status-override/index',
                'DELETE api/task-status-override/<id>' => 'task-status-override/delete',
                'POST api/task/sync-auto' => 'task/sync-auto',
                'GET api/task/contract-assignees' => 'task/contract-assignees',
                'POST api/task/contract' => 'task/create-contract',
                'POST api/lead/<id:\d+>/convert' => 'lead/convert',
                'GET api/file/project-pnr' => 'file/project-pnr',
                'POST api/file/contract-pair' => 'file/create-contract-pair',
                'POST api/file/<id:\d+>/move' => 'file/move',

                // ── CRM-owned financial plans (no accounting writes) ──
                'GET api/finance-plan' => 'finance-plan/index',
                'POST api/finance-plan' => 'finance-plan/create',
                'PATCH api/finance-plan/update' => 'finance-plan/update',
                'POST api/finance-plan/cancel' => 'finance-plan/cancel',

                // ── BTI plan draft ──
                'POST   api/bti-draft'                      => 'bti-draft/generate',
                'GET    api/bti-draft'                      => 'bti-draft/status',
                'GET    api/bti-draft/run'                  => 'bti-draft/run',

                // ── Notifications ──
                'GET    api/notifications'                  => 'notification/index',
                'POST   api/notifications/<id:\d+>/read'    => 'notification/read',
                'POST   api/notifications/read-all'         => 'notification/read-all',
                'DELETE api/notifications/<id:\d+>'         => 'notification/delete',
                'DELETE api/notifications'                  => 'notification/clear',

                // ── ЕИС (zakupki.gov.ru) ──
                'GET    api/eis/lookup'                     => 'eis/lookup',



                // ── Monthly services (custom actions) ──
                'POST api/monthly-project/<id:\d+>/sign-contract'      => 'monthly-project/sign-contract',
                'POST api/monthly-project/<id:\d+>/finish-setup'       => 'monthly-project/finish-setup',
                'POST api/monthly-project/<id:\d+>/toggle-force-majeure' => 'monthly-project/toggle-force-majeure',
                'POST api/monthly-project/<id:\d+>/renew'              => 'monthly-project/renew',
                'POST api/monthly-project/<id:\d+>/create-cycle-now'   => 'monthly-project/create-cycle-now',
                'POST api/monthly-service-cycle/<id:\d+>/mark-paid'    => 'monthly-service-cycle/mark-paid',
                'POST api/monthly-service-cycle/<id:\d+>/unmark-paid'  => 'monthly-service-cycle/unmark-paid',
                'POST api/monthly-service-cycle/<id:\d+>/generate-docs' => 'monthly-service-cycle/generate-docs',
                'POST api/monthly-service-cycle/<id:\d+>/save-survey'  => 'monthly-service-cycle/save-survey',



                // ── REST resources ──
                'POST api/checklist-template/upsert' => 'checklist-template/upsert',
                // CP constructor lines are stored in the shared price list by any CP former.
                'POST api/catalog-price-item/save-from-cp' => 'catalog-price-item/save-from-cp',
                ['class' => yii\rest\UrlRule::class, 'controller' => 'user',      'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'employee',  'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'role',      'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'catalog-price-item', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'legal-entity', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'checklist-template', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'checklist-item', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'document-template', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'lead',      'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'lead-activity', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'project',   'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'project-stage-data', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'project-assignee', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'project-timeline', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'task',      'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'task-pattern', 'prefix' => 'api', 'pluralize' => false],
                'GET api/comment/counts' => 'comment/counts',
                ['class' => yii\rest\UrlRule::class, 'controller' => 'comment',   'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'file',      'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'document-folder', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'questionnaire', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'stage-deadline', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'monthly-project', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'monthly-service-cycle', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'object-passport', 'prefix' => 'api', 'pluralize' => false],
                ['class' => yii\rest\UrlRule::class, 'controller' => 'maintenance-visit', 'prefix' => 'api', 'pluralize' => false],

                // ── Contact search (non-REST) ──
                'GET api/contact/search' => 'contact/search',
            ],
        ],
    ],
    'params' => [
        'corsAllowedOrigins' => $corsOrigins,
    ],
];
