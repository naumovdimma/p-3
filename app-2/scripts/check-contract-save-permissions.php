<?php

require_once __DIR__ . '/../backend/services/AuthorizationService.php';

function assertSameRoles(array $expected, array $actual, string $label): void
{
    sort($expected);
    sort($actual);
    if ($expected !== $actual) {
        throw new RuntimeException($label . ' role policy mismatch');
    }
}

$monthlyContractRoles = \backend\services\AuthorizationService::MONTHLY_CONTRACTS;
$projectFileRoles = \backend\services\AuthorizationService::TASKS;
$preflightRoles = array_values(array_unique(array_merge($monthlyContractRoles, $projectFileRoles)));

assertSameRoles(
    $monthlyContractRoles,
    \backend\services\AuthorizationService::fileUploadRoles('monthly_project', 'contract'),
    'Monthly signed contract upload',
);
assertSameRoles(
    $projectFileRoles,
    \backend\services\AuthorizationService::fileUploadRoles('monthly_project', 'invoice'),
    'Other monthly uploads',
);
assertSameRoles(
    $projectFileRoles,
    \backend\services\AuthorizationService::fileUploadRoles('monthly_project', 'contract', true),
    'Task-targeted monthly contract uploads',
);
assertSameRoles(
    $projectFileRoles,
    \backend\services\AuthorizationService::fileUploadRoles('project', 'contract_file_uploaded'),
    'Project signed contract upload',
);
assertSameRoles(
    $monthlyContractRoles,
    \backend\services\AuthorizationService::contractPairRoles('monthly_project'),
    'Generated monthly contract pair',
);
assertSameRoles(
    $projectFileRoles,
    \backend\services\AuthorizationService::contractPairRoles('project'),
    'Generated project contract pair',
);
assertSameRoles(
    $preflightRoles,
    \backend\services\AuthorizationService::allowedRolesFor('file', 'create'),
    'File upload preflight',
);
assertSameRoles(
    $preflightRoles,
    \backend\services\AuthorizationService::allowedRolesFor('file', 'create-contract-pair'),
    'Contract pair preflight',
);

fwrite(STDOUT, "PASS contract save role matrix\n");
