<?php

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

$applyCorsHeaders = static function (): void {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
    $allowedOrigins = array_values(array_filter(array_map(
        'trim',
        explode(',', getenv('CORS_ALLOWED_ORIGINS') ?: 'http://localhost:5571')
    )));

    if ($origin !== null) {
        header('Vary: Origin');

        if (in_array($origin, $allowedOrigins, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
        }
    }

    header('Access-Control-Allow-Methods: GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
};

if (is_string($path) && $method === 'OPTIONS' && str_starts_with($path, '/api/')) {
    $applyCorsHeaders();
    http_response_code(204);
    exit;
}

// Liveness must still work when the database is offline. Let Yii handle
// /api/health so readiness is checked against the actual application DB.
if (in_array($path, ['/', '/health'], true) && in_array($method, ['GET', 'HEAD'], true)) {
    $applyCorsHeaders();
    http_response_code(200);
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: no-store');

    $health = [
        'ok' => true,
        'service' => 'look-backend',
        'timestamp' => gmdate(DATE_ATOM),
    ];

    if ($method !== 'HEAD') {
        echo json_encode($health, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    exit;
}

// Uploaded files must be served by the API origin, not by the frontend SPA.
// Otherwise a document link receives index.html instead of the file bytes.
if (is_string($path) && str_starts_with($path, '/uploads/')) {
    $relativePath = str_replace('\\', '/', rawurldecode(substr($path, strlen('/uploads/'))));
    if ($relativePath === '' || str_contains($relativePath, '..')) {
        http_response_code(404);
        exit;
    }
    $uploadRoot = realpath(__DIR__ . '/uploads');
    $filePath = $uploadRoot ? realpath($uploadRoot . '/' . $relativePath) : false;
    if (!$filePath || !$uploadRoot || !str_starts_with($filePath, $uploadRoot . DIRECTORY_SEPARATOR) || !is_file($filePath)) {
        http_response_code(404);
        exit;
    }
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mimeType = $finfo ? (finfo_file($finfo, $filePath) ?: 'application/octet-stream') : 'application/octet-stream';
    if ($finfo) finfo_close($finfo);
    $downloadName = basename($filePath);
    header('Content-Type: ' . $mimeType);
    header('Content-Length: ' . (string) filesize($filePath));
    header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($downloadName));
    readfile($filePath);
    exit;
}

$file = __DIR__ . $path;

if ($path !== '/' && is_file($file)) {
    return false;
}

require __DIR__ . '/index.php';
