<?php

$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$diagnosticMode = is_string($requestPath)
    && $requestPath === '/api/__diag'
    && ($_GET['__diag'] ?? null) === '1';

defined('YII_DEBUG') or define('YII_DEBUG', $diagnosticMode);
if ($diagnosticMode && !defined('YII_ENABLE_ERROR_HANDLER')) {
    define('YII_ENABLE_ERROR_HANDLER', false);
}
defined('YII_ENV') or define('YII_ENV', 'prod');

$diagnosticStage = 'autoload';
$emitDiagnostic = static function (\Throwable $exception) use (&$diagnosticStage): void {
    $sanitize = static function (string $value): string {
        $patterns = [
            '/(?i)(password|passwd|pwd|secret|token|api[_-]?key|authorization|cookie|database_url|dsn)(\s*[:=]\s*)\S+/' => '$1$2[REDACTED]',
            '/(?i)(bearer\s+)[A-Za-z0-9._~+\/-]+/' => '$1[REDACTED]',
            '/(?i)([a-z][a-z0-9+.-]*:\/\/)[^@\s]+@/' => '$1[REDACTED]@',
        ];

        foreach ($patterns as $pattern => $replacement) {
            $value = preg_replace($pattern, $replacement, $value) ?? $value;
        }

        return substr($value, 0, 1000);
    };

    $trace = [];
    foreach (array_slice($exception->getTrace(), 0, 8) as $frame) {
        $trace[] = [
            'file' => isset($frame['file']) ? $sanitize((string) $frame['file']) : null,
            'line' => isset($frame['line']) ? (int) $frame['line'] : null,
            'class' => isset($frame['class']) ? $sanitize((string) $frame['class']) : null,
            'type' => isset($frame['type']) ? (string) $frame['type'] : null,
            'function' => isset($frame['function']) ? $sanitize((string) $frame['function']) : null,
        ];
    }

    while (ob_get_level() > 0) {
        @ob_end_clean();
    }

    http_response_code(500);
    header('Cache-Control: no-store');
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'ok' => false,
        'diagnostic' => true,
        'stage' => $diagnosticStage,
        'exception' => [
            'class' => get_class($exception),
            'message' => $sanitize($exception->getMessage()),
            'file' => $sanitize($exception->getFile()),
            'line' => $exception->getLine(),
            'trace' => $trace,
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit(1);
};

if ($diagnosticMode) {
    ini_set('display_errors', '0');
    set_exception_handler($emitDiagnostic);
    set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
        if (!(error_reporting() & $severity)) {
            return false;
        }

        throw new \ErrorException($message, 0, $severity, $file, $line);
    });
    register_shutdown_function(static function () use ($emitDiagnostic): void {
        $error = error_get_last();
        $fatalTypes = [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR];

        if ($error !== null && in_array($error['type'] ?? null, $fatalTypes, true)) {
            $emitDiagnostic(new \ErrorException(
                (string) ($error['message'] ?? 'Fatal error'),
                0,
                (int) ($error['type'] ?? E_ERROR),
                (string) ($error['file'] ?? __FILE__),
                (int) ($error['line'] ?? 0)
            ));
        }
    });
}

try {
    require __DIR__ . '/../../vendor/autoload.php';
    $diagnosticStage = 'yii';
    require __DIR__ . '/../../vendor/yiisoft/yii2/Yii.php';

    $diagnosticStage = 'config';
    $config = require __DIR__ . '/../config/look.php';

    $diagnosticStage = 'application';
    (new yii\web\Application($config))->run();
} catch (\Throwable $exception) {
    if ($diagnosticMode) {
        $emitDiagnostic($exception);
    }

    throw $exception;
}
