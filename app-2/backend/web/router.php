<?php

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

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
