<?php

namespace backend\services;

use JsonException;
use RuntimeException;

/**
 * File-backed queue for BTI draft recognition.
 *
 * The recognition call needs more time than the preview proxy keeps a single
 * HTTP request open, so the browser stores the payload, starts a dedicated
 * worker request and then polls the small status document.
 */
final class BtiDraftJobs
{
    private const TTL = 3600;
    private const MAX_JOBS = 128;
    private const MAX_RECORD_BYTES = 2 * 1024 * 1024;
    private const MAX_DIRECTORY_BYTES = 48 * 1024 * 1024;
    private const ID = '/^[a-f0-9]{32}$/';

    private string $directory;

    public function __construct(?string $directory = null)
    {
        $this->directory = $directory ?? '/tmp/look-backend-bti-jobs';
    }

    public function create(array $input, int $userId): string
    {
        $this->prepareDirectory();

        return $this->withDirectoryLock(function () use ($input, $userId): string {
            $this->collectGarbage();
            if ($this->jobCount() >= self::MAX_JOBS) {
                throw new \yii\web\HttpException(503, 'Recognition queue is full; try again later.');
            }

            $id = bin2hex(random_bytes(16));
            try {
                $payload = json_encode(
                    ['userId' => $userId, 'input' => $input],
                    JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
                );
            } catch (JsonException $exception) {
                throw new RuntimeException('Не удалось сохранить план для распознавания.', 0, $exception);
            }

            try {
                $this->write($this->path($id, 'input'), $payload);
                $this->writeStatus($id, ['status' => 'queued', 'userId' => $userId, 'updatedAt' => time()]);
            } catch (\Throwable $error) {
                @unlink($this->path($id, 'input'));
                @unlink($this->path($id, 'status'));
                throw $error;
            }
            return $id;
        });
    }

    /**
     * Atomically take the queued payload. Returns null when another request
     * already started, finished, or the id does not belong to this user.
     */
    public function claim(string $id, int $userId): ?array
    {
        if (!preg_match(self::ID, $id)) {
            return null;
        }
        $lock = fopen($this->path($id, 'lock'), 'c');
        if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            return null;
        }
        $status = $this->read($this->path($id, 'status'));
        $input = $this->read($this->path($id, 'input'));
        if ($status === null || ($status['userId'] ?? null) !== $userId
            || ($status['status'] ?? '') !== 'queued' || !is_array($input['input'] ?? null)) {
            flock($lock, LOCK_UN);
            fclose($lock);
            return null;
        }
        $this->withDirectoryLock(function () use ($id, $userId): void {
            $this->writeStatus($id, ['status' => 'running', 'userId' => $userId, 'updatedAt' => time()]);
            @unlink($this->path($id, 'input'));
        });
        return $input['input'];
    }

    public function complete(string $id, array $draft): void
    {
        $status = $this->read($this->path($id, 'status')) ?? [];
        $this->withDirectoryLock(function () use ($id, $status, $draft): void {
            $this->writeStatus($id, [
                'status' => 'done',
                'userId' => $status['userId'] ?? 0,
                'updatedAt' => time(),
                'draft' => $draft,
            ]);
        });
    }

    public function fail(string $id, int $code, string $message): void
    {
        $status = $this->read($this->path($id, 'status')) ?? [];
        $this->withDirectoryLock(function () use ($id, $status, $code, $message): void {
            $this->writeStatus($id, [
                'status' => 'error',
                'userId' => $status['userId'] ?? 0,
                'updatedAt' => time(),
                'code' => $code,
                'message' => $message,
            ]);
        });
    }

    public function status(string $id, int $userId): ?array
    {
        if (!preg_match(self::ID, $id)) {
            return null;
        }
        $status = $this->read($this->path($id, 'status'));
        if ($status === null || ($status['userId'] ?? null) !== $userId) {
            return null;
        }
        unset($status['userId']);
        return $status;
    }

    private function prepareDirectory(): void
    {
        if (!is_dir($this->directory) && !mkdir($this->directory, 0775, true) && !is_dir($this->directory)) {
            throw new RuntimeException('Не удалось подготовить очередь распознавания.');
        }
    }

    private function path(string $id, string $suffix): string
    {
        return $this->directory . '/' . $id . '.' . $suffix . '.json';
    }

    private function read(string $path): ?array
    {
        if (!is_file($path)) {
            return null;
        }
        $value = json_decode((string) file_get_contents($path), true);
        return is_array($value) ? $value : null;
    }

    private function write(string $path, string $contents): void
    {
        $size = strlen($contents);
        if ($size > self::MAX_RECORD_BYTES || $this->directorySize() + $size > self::MAX_DIRECTORY_BYTES) {
            throw new \yii\web\HttpException(503, 'Recognition queue storage is full; try again later.');
        }

        $temporary = $path . '.' . getmypid() . '.tmp';
        if (file_put_contents($temporary, $contents, LOCK_EX) === false || !rename($temporary, $path)) {
            @unlink($temporary);
            throw new RuntimeException('Не удалось подготовить очередь распознавания.');
        }
    }

    private function writeStatus(string $id, array $status): void
    {
        $this->write(
            $this->path($id, 'status'),
            (string) json_encode($status, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        );
    }

    /** Run the callback while serializing queue size checks and atomic writes. */
    private function withDirectoryLock(callable $callback)
    {
        $lock = fopen($this->directory . '/.queue.lock', 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            throw new RuntimeException('Не удалось подготовить очередь распознавания.');
        }

        try {
            return $callback();
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    private function jobCount(): int
    {
        return count(glob($this->directory . '/*.status.json') ?: []);
    }

    private function directorySize(): int
    {
        $size = 0;
        foreach (scandir($this->directory) ?: [] as $name) {
            if ($name === '.' || $name === '..') {
                continue;
            }
            $path = $this->directory . '/' . $name;
            clearstatcache(true, $path);
            if (is_file($path)) {
                $fileSize = filesize($path);
                if ($fileSize === false) {
                    throw new RuntimeException('Не удалось проверить очередь распознавания.');
                }
                $size += $fileSize;
            }
        }
        return $size;
    }

    private function collectGarbage(): void
    {
        $limit = time() - self::TTL;
        foreach (glob($this->directory . '/*') ?: [] as $file) {
            clearstatcache(true, $file);
            if (is_file($file) && @filemtime($file) < $limit) {
                @unlink($file);
            }
        }
    }
}
