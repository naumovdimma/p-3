<?php

namespace backend\services;

use backend\models\Task;

/** Removes unfinished tasks when an ordinary project is closed. */
final class ProjectTaskCleanupService
{
    private const CLOSED_STAGES = ['completed', 'cancelled'];

    /**
     * Delete only unfinished tasks for the project. The operation is safe to
     * repeat and must be called inside the caller's transaction.
     */
    public static function deleteUnfinished(int $projectId, string $stage): int
    {
        if (!in_array($stage, self::CLOSED_STAGES, true)) {
            return 0;
        }

        return (int) Task::deleteAll([
            'and',
            ['project_id' => $projectId],
            ['<>', 'status', 'done'],
        ]);
    }

    public static function isClosed(string $stage): bool
    {
        return in_array($stage, self::CLOSED_STAGES, true);
    }
}
