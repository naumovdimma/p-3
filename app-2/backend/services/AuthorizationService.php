<?php

namespace backend\services;

use backend\models\Employee;
use backend\models\Task;
use backend\models\User;
use Yii;
use yii\web\ForbiddenHttpException;

/**
 * The server-side copy of the initial UI role matrix.
 *
 * Named contract tasks also require access to the individual assignment.
 */
final class AuthorizationService
{
    public const CATALOG_MANAGERS = ['director', 'admin'];
    public const FULL = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin'];
    public const PROJECT_READ = ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'agent', 'tender_specialist', 'admin'];
    public const TASKS = ['director', 'deputy_director', 'tech_director', 'engineer', 'designer', 'chief_accountant', 'accountant', 'supply', 'commissioning_engineer', 'service_engineer', 'installation_team', 'tender_specialist', 'admin'];
    public const CHAT = ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'designer', 'chief_accountant', 'accountant', 'supply', 'tender_specialist', 'commissioning_engineer', 'service_engineer', 'installation_team'];
    public const MONTHLY = ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'chief_accountant', 'accountant', 'admin', 'service_engineer'];
    /** Roles shown the monthly contract controls in MonthlyProjectSheet. */
    public const MONTHLY_CONTRACTS = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin', 'chief_accountant', 'accountant'];
    public const OBJECTS = ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'designer', 'supply', 'admin', 'commissioning_engineer', 'service_engineer', 'installation_team'];
    public const MAINTENANCE = ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'service_engineer', 'installation_team', 'commissioning_engineer', 'admin'];
    public const LEADS = ['director', 'deputy_director', 'head_manager', 'agent'];
    public const EMPLOYEE_READ = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin', 'tech_director', 'agent'];
    public const FINANCE = ['director', 'deputy_director', 'chief_accountant', 'accountant', 'admin'];

    /**
     * Roles that may prepare a commercial proposal. Forming a CP writes the
     * project sales snapshot, which already requires project update rights.
     * The same roles may store a CP position in the shared price list.
     */
    public const CP_FORMERS = self::FULL;

    private const ALL = ['director', 'deputy_director', 'chief_accountant', 'accountant', 'tech_director', 'engineer', 'head_manager', 'object_manager', 'designer', 'supply', 'tender_specialist', 'commissioning_engineer', 'service_engineer', 'installation_team', 'admin', 'agent'];

    public static function currentUser(): User
    {
        return AuthenticationService::currentUser();
    }

    public static function role(User $user): ?string
    {
        $employee = Employee::findOne(['user_id' => $user->id]);
        if ($employee?->primary_role && in_array($employee->primary_role, self::ALL, true)) {
            return $employee->primary_role;
        }

        // Some authentication providers expose the canonical application role on
        // the user record. Use it only when the attribute exists and is known;
        // never let an arbitrary user value bypass the role matrix.
        if ($user->hasAttribute('role')) {
            $userRole = $user->getAttribute('role');
            if (is_string($userRole) && in_array($userRole, self::ALL, true)) {
                return $userRole;
            }
        }

        return null;
    }

    public static function require(string $controller, string $action, ?User $user = null): User
    {
        $user = $user ?: self::currentUser();
        return self::requireRoles($user, self::allowedRolesFor($controller, $action));
    }

    /** The generic upload endpoint has one narrow monthly signed-contract exception. */
    public static function requireFileUpload(string $entityType, ?string $category, ?User $user = null, bool $hasTaskTarget = false): User
    {
        $user = $user ?: self::currentUser();
        return self::requireRoles($user, self::fileUploadRoles($entityType, $category, $hasTaskTarget));
    }

    /** Generated contract pairs keep the existing project policy, with the monthly UI's contract writers. */
    public static function requireContractPair(string $entityType, ?User $user = null): User
    {
        $user = $user ?: self::currentUser();
        return self::requireRoles($user, self::contractPairRoles($entityType));
    }

    /** @return string[] */
    public static function fileUploadRoles(string $entityType, ?string $category, bool $hasTaskTarget = false): array
    {
        if (!$hasTaskTarget && $entityType === 'monthly_project' && $category === 'contract') {
            return self::MONTHLY_CONTRACTS;
        }
        return self::TASKS;
    }

    /** @return string[] */
    public static function contractPairRoles(string $entityType): array
    {
        return $entityType === 'monthly_project' ? self::MONTHLY_CONTRACTS : self::TASKS;
    }

    /** @return string[] */
    public static function allowedRolesFor(string $controller, string $action): array
    {
        $operation = self::operation($action);
        return self::rules()[$controller][$operation] ?? [];
    }

    private static function requireRoles(User $user, array $allowed): User
    {
        $role = self::role($user);
        if (!$role || !in_array($role, $allowed, true)) {
            throw new ForbiddenHttpException('Недостаточно прав для этого действия');
        }
        Yii::$app->params['currentUser'] = $user;
        Yii::$app->params['currentUserRole'] = $role;
        return $user;
    }

    public static function requireTaskAccess(Task $task, User $user): void
    {
        if ($task->isAssignedContractTask()
            && (int) $task->assignee_employee_id !== (int) $user->employee?->id
            && !in_array(self::role($user), self::FINANCE, true)) {
            throw new ForbiddenHttpException('Нет доступа к задаче договора');
        }
    }

    private static function operation(string $action): string
    {
        if (in_array($action, ['index', 'view', 'counts'], true)) {
            return 'read';
        }
        if ($action === 'create-contract-pair') {
            return 'create-contract-pair';
        }
        if ($action === 'save-from-cp') {
            return 'save-from-cp';
        }
        if (in_array($action, ['contract-assignees', 'create-contract'], true)) {
            return $action;
        }
        if (in_array($action, ['create', 'upsert', 'bulk-upsert'], true)) {
            return 'create';
        }
        if (in_array($action, ['assign-installer', 'request-installer', 'assign-designer', 'request-designer', 'unassign-designer', 'assign-survey', 'request-survey', 'unassign-survey'], true)) return $action;
        if (in_array($action, ['update', 'read', 'mark-paid', 'unmark-paid', 'generate-docs', 'save-survey'], true)) {
            return 'update';
        }
        return $action === 'delete' ? 'delete' : 'update';
    }

    /** @return array<string, array<string, string[]>> */
    private static function rules(): array
    {
        return [
            'project' => ['read' => self::PROJECT_READ, 'create' => self::FULL, 'update' => self::FULL, 'assign-installer' => ['director', 'deputy_director', 'tech_director'], 'request-installer' => ['head_manager', 'object_manager'], 'assign-designer' => ['director', 'deputy_director', 'tech_director'], 'request-designer' => ['head_manager', 'object_manager'], 'unassign-designer' => ['director', 'deputy_director', 'tech_director'], 'assign-survey' => ['director', 'deputy_director', 'tech_director'], 'request-survey' => ['head_manager', 'object_manager'], 'unassign-survey' => ['director', 'deputy_director', 'tech_director'], 'delete' => self::FULL],
            'lead' => ['read' => self::LEADS, 'create' => self::LEADS, 'update' => self::FULL, 'convert' => self::FULL, 'delete' => self::FULL],
            'lead-activity' => ['read' => self::LEADS, 'create' => self::LEADS, 'update' => self::LEADS],
            'task' => ['read' => self::TASKS, 'create' => self::FULL, 'update' => self::TASKS, 'delete' => self::FULL,
                'contract-assignees' => self::FINANCE, 'create-contract' => self::FINANCE],
            'comment' => ['read' => array_merge(self::PROJECT_READ, self::TASKS, self::LEADS, self::MONTHLY, self::OBJECTS), 'create' => array_merge(self::PROJECT_READ, self::TASKS, self::LEADS, self::MONTHLY, self::OBJECTS), 'update' => self::FULL, 'delete' => self::FULL],
            'file' => [
                'read' => self::PROJECT_READ,
                // The controller applies a target/category-specific check before any upload is saved.
                'create' => array_values(array_unique(array_merge(self::TASKS, self::MONTHLY_CONTRACTS))),
                'create-contract-pair' => array_values(array_unique(array_merge(self::TASKS, self::MONTHLY_CONTRACTS))),
                'update' => self::FULL,
                'delete' => self::FULL,
            ],
            'document-folder' => ['read' => self::PROJECT_READ, 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
            'object-passport' => ['read' => self::OBJECTS, 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
            'maintenance-visit' => ['read' => self::MAINTENANCE, 'create' => self::MAINTENANCE, 'update' => self::MAINTENANCE, 'delete' => self::FULL],
            'monthly-project' => ['read' => self::MONTHLY, 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
            'monthly-service-cycle' => ['read' => self::MONTHLY, 'update' => self::FULL],
            'finance-plan' => ['read' => self::FINANCE, 'create' => self::FINANCE, 'update' => self::FINANCE],
            'bti-draft' => ['update' => ['director', 'deputy_director', 'tech_director', 'designer', 'admin']],
            'project-assignee' => ['read' => self::PROJECT_READ, 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
            'project-timeline' => ['read' => self::PROJECT_READ, 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
            'project-stage-data' => ['read' => self::PROJECT_READ, 'create' => self::FULL, 'update' => self::FULL],
            'questionnaire' => ['read' => self::PROJECT_READ, 'create' => self::FULL, 'update' => self::FULL],
            'stage-deadline' => ['read' => self::PROJECT_READ, 'create' => self::FULL, 'update' => self::FULL],
            'task-pattern' => ['read' => self::CATALOG_MANAGERS, 'create' => self::CATALOG_MANAGERS, 'update' => self::CATALOG_MANAGERS, 'delete' => self::CATALOG_MANAGERS],
            'task-status-override' => ['read' => array_merge(self::TASKS, ['admin']), 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
            'chat-conversation' => ['read' => self::CHAT, 'create' => self::CHAT, 'update' => self::CHAT, 'delete' => self::FULL],
            'chat-message' => ['read' => self::CHAT, 'create' => self::CHAT, 'delete' => self::FULL],
            'chat-attachment' => ['create' => self::CHAT],
            'notification' => ['read' => self::ALL, 'update' => self::ALL, 'delete' => self::ALL],
            'contact' => ['read' => self::LEADS],
        'employee' => ['read' => self::EMPLOYEE_READ, 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
            'role' => ['read' => ['director', 'admin']],
            'catalog-price-item' => ['read' => self::ALL, 'create' => self::CATALOG_MANAGERS, 'update' => self::CATALOG_MANAGERS, 'delete' => self::CATALOG_MANAGERS, 'save-from-cp' => self::CP_FORMERS],
            'legal-entity' => ['read' => self::ALL, 'create' => self::CATALOG_MANAGERS, 'update' => self::CATALOG_MANAGERS, 'delete' => self::CATALOG_MANAGERS],
            'checklist-template' => ['read' => self::ALL, 'create' => self::CATALOG_MANAGERS, 'update' => self::CATALOG_MANAGERS, 'delete' => self::CATALOG_MANAGERS],
            'checklist-item' => ['read' => self::ALL, 'create' => self::CATALOG_MANAGERS, 'update' => self::CATALOG_MANAGERS, 'delete' => self::CATALOG_MANAGERS],
            'document-template' => ['read' => self::ALL, 'create' => self::CATALOG_MANAGERS, 'update' => self::CATALOG_MANAGERS, 'delete' => self::CATALOG_MANAGERS],
            'user' => ['read' => self::FULL, 'create' => self::FULL, 'update' => self::FULL, 'delete' => self::FULL],
        ];
    }
}
