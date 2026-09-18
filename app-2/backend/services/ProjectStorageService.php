<?php

namespace backend\services;

use Yii;

/**
 * Small server-only adapter for Amazi Project Storage.
 *
 * Database rows keep only the opaque `storage://...` object reference. Signed
 * download URLs are requested on demand and are never persisted or returned
 * together with the project storage credential.
 */
final class ProjectStorageService
{
    private const STORAGE_PATH_PREFIX = 'storage://';

    public static function isConfigured(): bool
    {
        return trim((string) getenv('AMAZI_STORAGE_API_URL')) !== ''
            && trim((string) getenv('AMAZI_STORAGE_PROJECT_TOKEN')) !== '';
    }

    public static function pathForObject(string $objectId): string
    {
        return self::STORAGE_PATH_PREFIX . $objectId;
    }

    public static function objectIdFromPath(?string $path): ?string
    {
        if (!is_string($path) || !str_starts_with($path, self::STORAGE_PATH_PREFIX)) {
            return null;
        }

        $objectId = substr($path, strlen(self::STORAGE_PATH_PREFIX));
        return $objectId !== '' ? $objectId : null;
    }

    /** Upload a local file and return its opaque storage object id. */
    public static function uploadFile(string $filePath, string $originalName, ?string $mimeType = null): string
    {
        if (!self::isConfigured()) {
            throw new \RuntimeException('Project storage is not configured');
        }
        if (!is_readable($filePath)) {
            throw new \RuntimeException('Upload source is not readable');
        }

        $contents = file_get_contents($filePath);
        if ($contents === false) {
            throw new \RuntimeException('Failed to read upload source');
        }

        $boundary = '----look-storage-' . bin2hex(random_bytes(16));
        $safeName = str_replace(["\r", "\n", '"', '\\'], '_', basename($originalName));
        $contentType = $mimeType && preg_match('/^[A-Za-z0-9!#$%&*+.^_`|~-]+\/[A-Za-z0-9!#$%&*+.^_`|~-]+$/', $mimeType)
            ? $mimeType
            : 'application/octet-stream';
        $body = '--' . $boundary . "\r\n"
            . 'Content-Disposition: form-data; name="file"; filename="' . $safeName . "\"\r\n"
            . 'Content-Type: ' . $contentType . "\r\n\r\n"
            . $contents . "\r\n--" . $boundary . "--\r\n";

        [$response] = self::request('POST', '/uploads', $body, [
            'Content-Type: multipart/form-data; boundary=' . $boundary,
            'Content-Length: ' . strlen($body),
        ]);
        $payload = json_decode($response, true);
        $objectId = self::findString($payload, ['objectId', 'object_id', 'id']);
        if (!$objectId) {
            throw new \RuntimeException('Storage upload returned no object id');
        }

        return $objectId;
    }

    /** Return a short-lived signed URL for an opaque object reference. */
    public static function downloadUrl(string $objectId): ?string
    {
        if (!self::isConfigured() || $objectId === '') {
            return null;
        }

        [$response] = self::request('GET', '/objects/' . rawurlencode($objectId) . '/download');
        $payload = json_decode($response, true);
        $url = self::findString($payload, ['url', 'downloadUrl', 'download_url']);
        if ($url && preg_match('/^https?:\/\//i', $url)) {
            return $url;
        }

        $trimmed = trim($response);
        return preg_match('/^https?:\/\//i', $trimmed) ? $trimmed : null;
    }

    public static function deleteObject(string $objectId): void
    {
        if (!self::isConfigured() || $objectId === '') {
            return;
        }

        self::request('DELETE', '/objects/' . rawurlencode($objectId));
    }

    /** Resolve a persisted path for API consumers without exposing storage credentials. */
    public static function resolveDownloadPath(?string $path): string
    {
        $objectId = self::objectIdFromPath($path);
        if (!$objectId) {
            return (string) ($path ?? '');
        }

        try {
            return self::downloadUrl($objectId) ?? '';
        } catch (\Throwable $error) {
            Yii::warning('Project storage download URL is unavailable', __METHOD__);
            return '';
        }
    }

    /** Resolve a legacy /uploads path safely inside the local upload directory. */
    public static function resolveLegacyLocalPath(?string $path): ?string
    {
        if (!is_string($path) || !str_starts_with($path, '/uploads/')) {
            return null;
        }

        $relative = str_replace('\\', '/', rawurldecode(substr($path, strlen('/uploads/'))));
        if ($relative === '' || str_contains($relative, '..')) {
            return null;
        }

        $root = realpath(Yii::getAlias('@app/web/uploads'));
        $resolved = $root ? realpath($root . '/' . $relative) : false;
        if (!$root || !$resolved || !str_starts_with($resolved, $root . DIRECTORY_SEPARATOR) || !is_file($resolved)) {
            return null;
        }

        return $resolved;
    }

    /** @return array{0:string,1:array<int,string>} */
    private static function request(string $method, string $path, ?string $body = null, array $extraHeaders = []): array
    {
        $baseUrl = rtrim((string) getenv('AMAZI_STORAGE_API_URL'), '/');
        $token = trim((string) getenv('AMAZI_STORAGE_PROJECT_TOKEN'));
        if ($baseUrl === '' || $token === '') {
            throw new \RuntimeException('Project storage is not configured');
        }

        $headers = array_merge([
            'Authorization: Bearer ' . $token,
            'Accept: application/json',
        ], $extraHeaders);
        $context = stream_context_create([
            'http' => [
                'method' => $method,
                'header' => implode("\r\n", $headers),
                'content' => $body ?? '',
                'ignore_errors' => true,
                'timeout' => 90,
            ],
        ]);
        $response = @file_get_contents($baseUrl . '/' . ltrim($path, '/'), false, $context);
        $responseHeaders = $http_response_header ?? [];
        $statusCode = self::statusCode($responseHeaders);
        if ($response === false || $statusCode < 200 || $statusCode >= 300) {
            throw new \RuntimeException('Project storage request failed with HTTP ' . ($statusCode ?: 'unknown'));
        }

        return [$response, $responseHeaders];
    }

    /** @param mixed $payload */
    private static function findString($payload, array $keys): ?string
    {
        if (!is_array($payload)) {
            return null;
        }
        foreach ($keys as $key) {
            if (isset($payload[$key]) && is_string($payload[$key]) && $payload[$key] !== '') {
                return $payload[$key];
            }
        }
        foreach ($payload as $value) {
            $found = self::findString($value, $keys);
            if ($found) {
                return $found;
            }
        }
        return null;
    }

    /** @param array<int,string> $headers */
    private static function statusCode(array $headers): int
    {
        foreach ($headers as $header) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})\b/', $header, $match)) {
                return (int) $match[1];
            }
        }
        return 0;
    }
}
