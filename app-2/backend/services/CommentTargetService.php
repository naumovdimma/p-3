<?php

namespace backend\services;

use backend\models\Lead;
use backend\models\MonthlyProject;
use backend\models\ObjectPassport;
use backend\models\Project;
use backend\models\Task;
use backend\models\User;
use yii\web\BadRequestHttpException;
use yii\web\ForbiddenHttpException;

/** Resolves and authorizes the single target namespace used by comments. */
final class CommentTargetService
{
    private const TARGETS = [
        'project' => [Project::class, 'PROJECT_READ'],
        'task' => [Task::class, 'TASKS'],
        'lead' => [Lead::class, 'LEADS'],
        'monthly_project' => [MonthlyProject::class, 'MONTHLY'],
        'object_passport' => [ObjectPassport::class, 'OBJECTS'],
    ];

    /** @return array{type:string,id:int,model:object} */
    public static function resolve(string $type, $id): array
    {
        $type = trim($type);
        if (!isset(self::TARGETS[$type]) || filter_var($id, FILTER_VALIDATE_INT) === false || (int) $id < 1) {
            throw new BadRequestHttpException('entity_type и entity_id должны задавать поддержанный target');
        }

        [$class] = self::TARGETS[$type];
        $model = $class::findOne((int) $id);
        if (!$model) {
            throw new BadRequestHttpException('Указанная сущность не существует');
        }

        return ['type' => $type, 'id' => (int) $id, 'model' => $model];
    }

    public static function resolveForUser(string $type, $id, string $operation, ?User $user = null): array
    {
        $target = self::resolve($type, $id);
        $user = $user ?: AuthenticationService::currentUser();
        [, $constant] = self::TARGETS[$target['type']];
        $allowed = constant(AuthorizationService::class . '::' . $constant);
        $role = AuthorizationService::role($user);
        if (!$role || !in_array($role, $allowed, true)) {
            throw new ForbiddenHttpException('Недостаточно прав для этого target');
        }
        if ($target['model'] instanceof Task) {
            AuthorizationService::requireTaskAccess($target['model'], $user);
        }
        return $target;
    }
}
