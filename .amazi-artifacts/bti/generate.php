<?php

$root = dirname(__DIR__, 2);
require $root . '/app-2/backend/services/BtiDraftService.php';

$input = json_decode(file_get_contents(__DIR__ . '/request-body.json'), true, 512, JSON_THROW_ON_ERROR);
$started = microtime(true);
try {
    $draft = (new backend\services\BtiDraftService())->generate($input);
    file_put_contents(
        __DIR__ . '/draft.json',
        json_encode($draft, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)
    );
    echo json_encode([
        'ok' => true,
        'ms' => (int) round((microtime(true) - $started) * 1000),
        'walls' => count($draft['walls']),
        'calibration' => $draft['calibration'],
        'wallSample' => array_slice($draft['walls'], 0, 5),
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), PHP_EOL;
} catch (Throwable $exception) {
    echo json_encode([
        'ok' => false,
        'ms' => (int) round((microtime(true) - $started) * 1000),
        'class' => get_class($exception),
        'message' => $exception->getMessage(),
        'code' => $exception->getCode(),
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), PHP_EOL;
    exit(1);
}
