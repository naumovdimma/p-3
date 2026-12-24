<?php

// Use only on a disposable, seeded PostgreSQL instance. No external storage or HTTP calls.
use backend\models\Employee;
use backend\models\File;
use backend\models\MaintenanceVisit;
use backend\models\MonthlyAddress;
use backend\models\MonthlyProject;
use backend\models\MonthlyServiceCycle;
use backend\models\ObjectPassport;
use backend\services\MaintenanceIntegrationService as Integration;
use yii\web\ConflictHttpException;

if (PHP_SAPI !== 'cli' || !in_array('--disposable-db', $argv, true)
    || parse_url((string) getenv('DATABASE_URL'), PHP_URL_HOST) !== '127.0.0.1'
    || getenv('YII_ENV') !== 'test') {
    exit("Use --disposable-db with YII_ENV=test on loopback only.\n");
}
require __DIR__ . '/../vendor/autoload.php';
require __DIR__ . '/../vendor/yiisoft/yii2/Yii.php';
new yii\console\Application(require __DIR__ . '/../console/config/look.php');

function expectVisit(bool $ok, string $test): void
{
    if (!$ok) throw new RuntimeException("FAIL $test");
    echo "PASS $test\n";
}

$tx = Yii::$app->db->beginTransaction();
try {
    $worker = Employee::findOne(['primary_role' => 'engineer']);
    if (!$worker) throw new RuntimeException('Seed an engineer first');
    $tag = bin2hex(random_bytes(3));
    $month = date('Y-m-01');
    $previous = date('Y-m-d', strtotime("$month -1 month"));
    $objects = [];
    foreach (['Северная, 14', 'Южная, 3'] as $label) {
        $object = new ObjectPassport();
        $object->address = "Тест $tag · $label";
        $object->client_name = "Тест ТО $tag";
        $object->responsible_engineer_id = $worker->id;
        if (!$object->save()) throw new RuntimeException('Fixture object');
        $objects[] = $object;
    }
    $project = new MonthlyProject();
    $project->title = "ТО · Два объекта $tag";
    $project->client_name = "Тест ТО $tag";
    $project->status = 'recurring';
    $project->contract_start_date = $previous;
    $project->contract_end_date = date('Y-m-d', strtotime("$month +1 year"));
    $project->monthly_amount = 18000;
    if (!$project->save()) throw new RuntimeException('Fixture contract');
    $states = [];
    foreach ($objects as $o) {
        $address = new MonthlyAddress();
        $address->monthly_project_id = $project->id;
        $address->object_id = $o->id;
        $address->address = $o->address;
        if (!$address->save()) throw new RuntimeException('Fixture address');
        $states[] = ['address_id' => (string) $address->id, 'state' => 'green'];
    }
    foreach ([$previous, $month] as $date) {
        $cycle = new MonthlyServiceCycle();
        $cycle->monthly_project_id = $project->id;
        $cycle->period_year = (int) substr($date, 0, 4);
        $cycle->period_month = (int) substr($date, 5, 2);
        $cycle->billing_date = $date;
        $cycle->amount = 18000;
        $cycle->survey = ['objects' => $states, 'comment' => "Комментарий за $date"];
        if (!$cycle->save()) throw new RuntimeException('Fixture cycle');
    }
    $submit = static function ($o, $key, $date, $fields, $rev = 1, $status = 'submitted') use ($worker, $tag) {
        $payload = [
            'employee_id' => (int) $worker->id, 'submission_id' => "$tag-$key-$rev",
            'changed_at' => sprintf('2026-01-01T10:%02d:00Z', $rev), 'status' => $status,
            'fields' => $fields, 'visit_date' => $date,
        ];
        if (!str_starts_with($key, 'legacy')) $payload['visit_uid'] = $key;
        if ($status === null) unset($payload['status']);
        return Integration::syncObject((int) $o->id, $payload, []);
    };
    [$north, $south] = $objects;
    $fields = ['to_apu_equipment' => 'БУУ-02', 'to_apu_signal' => true, 'to_apu_comment' => 'Проверили основной канал'];
    $first = $submit($north, 'check', $month, $fields, 1, 'in_progress');
    expectVisit($first['monthly_project_id'] === (int) $project->id, 'exact contract from object and date');
    expectVisit($first === $submit($north, 'check', $month, $fields, 1, 'in_progress'), 'retry idempotency');
    $second = $submit($north, 'check', $month, ['to_rspi_fire' => true], 3);
    expectVisit($second['maintenance_id'] === $first['maintenance_id'], 'partial edit keeps ID');
    try {
        $submit($north, 'check', $month, ['to_apu_signal' => false], 2);
        throw new RuntimeException('Stale edit accepted');
    } catch (ConflictHttpException $e) {
        echo "PASS stale edit rejected\n";
    }
    $repeat = $submit($north, 'repeat', $month, ['to_apu_comment' => 'Повторный выезд. Проверили резервный канал', 'to_apu_wipe' => true]);
    $older = $submit($north, 'older', $previous, ['to_apu_comment' => 'Плановая проверка за прошлый месяц']);
    $other = $submit($south, 'legacy-1', $month, ['to_apu_comment' => 'Замена аккумулятора', 'to_rspi_battery' => true]);
    $prior = $submit($south, 'legacy-2', $previous, ['to_apu_comment' => 'Проверка журналов']);
    expectVisit($prior['maintenance_id'] !== $other['maintenance_id'], 'legacy submissions in separate months');
    expectVisit((int) MaintenanceVisit::find()->where(['monthly_project_id' => $project->id])->count() === 5, 'five visits across two sites and months');
    $latest = Integration::getObject((int) $north->id)['maintenance'];
    expectVisit($latest['maintenance_id'] === $repeat['maintenance_id'] && !isset($latest['values']['to_rspi_fire']), 'latest questionnaire isolated from older edits');
    $saved = MaintenanceVisit::findOne($first['maintenance_id']);
    expectVisit($saved->data['to_apu_signal'] === true && $saved->data['to_rspi_fire'] === true, 'partial fields preserved');
    // Test-only references to existing static preview assets. No uploads or storage writes.
    foreach ([$first, $other] as $visit) {
        foreach (['journal_photo' => 'Журнал', 'to_apu_photos' => 'Фото работ', 'protocol' => 'Протокол'] as $field => $name) {
            $file = new File();
            $file->entity_type = 'maintenance_visit';
            $file->entity_id = $visit['maintenance_id'];
            $file->category = $field;
            $file->original_name = "$name №{$file->entity_id}.jpg";
            $file->path = '/og-image.jpg';
            $file->mime_type = 'image/jpeg';
            if (!$file->save()) throw new RuntimeException('Fixture attachment');
        }
    }
    expectVisit(count(MaintenanceVisit::findOne($first['maintenance_id'])->files) === 3
        && count(MaintenanceVisit::findOne($repeat['maintenance_id'])->files) === 0, 'file ownership per visit');
    $extra = Yii::$app->db->beginTransaction();
    $start = $submit($south, 'legacy-3', $month, $fields, 1, 'in_progress');
    $finish = $submit($south, 'legacy-3', $month, ['to_apu_signal' => false], 2, null);
    $another = $submit($south, 'legacy-4', $month, $fields, 1, null);
    expectVisit($start['maintenance_id'] === $finish['maintenance_id']
        && $finish['maintenance_id'] !== $other['maintenance_id']
        && $finish['maintenance_id'] !== $another['maintenance_id'], 'legacy partial edit and new same-day submission without status');
    try {
        $submit($north, 'check', $previous, $fields, 4);
        throw new RuntimeException('Visit date overwritten');
    } catch (ConflictHttpException $e) {
        echo "PASS another date needs a new UID\n";
    }
    $overlap = new MonthlyProject();
    $overlap->title = "Overlap $tag";
    $overlap->status = 'recurring';
    $overlap->object_id = $north->id;
    if (!$overlap->save()) throw new RuntimeException('Overlapping contract');
    $unknown = $submit($north, 'unknown', $month, $fields);
    expectVisit($unknown['monthly_project_id'] === null, 'no guessed contract on overlap');
    $undated = $submit($south, 'undated', null, $fields);
    expectVisit($undated['monthly_project_id'] === null, 'no guessed month without date');
    $extra->rollBack();
    if (in_array('--keep-preview', $argv, true)) {
        $tx->commit();
        echo "Preview: /monthly?monthly=$project->id | $project->title | object={$north->id}\n";
    }
} finally {
    if ($tx->isActive) $tx->rollBack();
}
