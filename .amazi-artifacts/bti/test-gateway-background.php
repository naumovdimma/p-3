<?php

$base = rtrim((string) getenv('AMAZI_AI_GATEWAY_OPENAI_BASE_URL'), '/');
$key = (string) getenv('AMAZI_AI_GATEWAY_OPENAI_API_KEY');
if ($base === '' || $key === '') {
    fwrite(STDERR, "Gateway environment is missing\n");
    exit(2);
}

function call(string $url, string $key, ?array $payload): array
{
    $curl = curl_init($url);
    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Content-Type: application/json'],
    ];
    if ($payload !== null) {
        $options[CURLOPT_POST] = true;
        $options[CURLOPT_POSTFIELDS] = json_encode($payload, JSON_THROW_ON_ERROR);
    }
    curl_setopt_array($curl, $options);
    $started = microtime(true);
    $raw = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    return [
        'status' => $status,
        'ms' => (int) round((microtime(true) - $started) * 1000),
        'json' => is_string($raw) ? json_decode($raw, true) : null,
        'raw' => is_string($raw) ? substr($raw, 0, 1200) : '',
    ];
}

$created = call($base . '/responses', $key, [
    'model' => 'gpt-6.1-terra',
    'input' => 'Return only JSON: {"ok":true}',
    'max_output_tokens' => 32,
    'background' => true,
]);
echo json_encode([
    'create_status' => $created['status'],
    'create_ms' => $created['ms'],
    'create_keys' => is_array($created['json']) ? array_keys($created['json']) : [],
    'id' => $created['json']['id'] ?? null,
    'state' => $created['json']['status'] ?? null,
    'error' => $created['json']['error'] ?? null,
    'raw' => $created['status'] >= 300 ? $created['raw'] : null,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), "\n";

$id = $created['json']['id'] ?? null;
if (!is_string($id) || $id === '') {
    exit(1);
}

for ($attempt = 1; $attempt <= 60; $attempt++) {
    sleep(1);
    $poll = call($base . '/responses/' . rawurlencode($id), $key, null);
    $state = $poll['json']['status'] ?? null;
    echo json_encode([
        'attempt' => $attempt,
        'poll_status' => $poll['status'],
        'state' => $state,
        'error' => $poll['json']['error'] ?? null,
    ], JSON_UNESCAPED_SLASHES), "\n";
    if (in_array($state, ['completed', 'failed', 'cancelled', 'incomplete'], true)) {
        $text = null;
        foreach ($poll['json']['output'] ?? [] as $item) {
            foreach ($item['content'] ?? [] as $part) {
                if (($part['type'] ?? '') === 'output_text') {
                    $text = $part['text'] ?? null;
                }
            }
        }
        echo json_encode(['final_text' => $text], JSON_UNESCAPED_SLASHES), "\n";
        break;
    }
}
