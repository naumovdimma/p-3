<?php

use yii\db\Connection;

$databaseUrl = getenv('DATABASE_URL');

if ($databaseUrl !== false && $databaseUrl !== '') {
    $parts = parse_url($databaseUrl);

    if ($parts === false || !isset($parts['host'], $parts['path'], $parts['user'])) {
        throw new RuntimeException('DATABASE_URL is invalid.');
    }

    $scheme = $parts['scheme'] ?? 'postgresql';
    if (!in_array($scheme, ['postgres', 'postgresql'], true)) {
        throw new RuntimeException('DATABASE_URL must use PostgreSQL.');
    }

    return [
        'class' => Connection::class,
        'dsn' => sprintf(
            'pgsql:host=%s;port=%d;dbname=%s',
            $parts['host'],
            $parts['port'] ?? 5432,
            ltrim($parts['path'], '/')
        ),
        'username' => rawurldecode($parts['user']),
        'password' => rawurldecode($parts['pass'] ?? ''),
        'charset' => 'utf8',
    ];
}

return [
    'class' => Connection::class,
    'dsn' => 'mysql:host=' . getenv('DB_HOST') . ';dbname=' . getenv('DB_NAME'),
    'username' => getenv('DB_USER'),
    'password' => getenv('DB_PASS'),
    'charset' => 'utf8mb4',
];
