<?php

namespace backend\services;

use backend\models\Employee;
use backend\models\Lead;
use backend\models\ObjectPassport;
use backend\models\Project;
use Yii;
use yii\web\NotFoundHttpException;

/**
 * Привязка лида и проекта к паспорту объекта.
 *
 * Проект без объекта нельзя нормально обслуживать: паспорт нужен для ТО,
 * монтажа и истории. При конвертации лида объект берётся из явного выбора
 * менеджера, из самого лида, находится по адресу в реестре «Объекты» или
 * создаётся по данным лида.
 */
final class ObjectPassportLinkService
{
    /**
     * @return array{id: ?int, address: string, created: bool, matched: bool}
     */
    public static function forLead(Lead $lead, ?int $objectId = null): array
    {
        if ($objectId !== null) {
            $selected = ObjectPassport::findOne($objectId);
            if (!$selected) {
                throw new NotFoundHttpException('Объект не найден');
            }

            return [
                'id' => (int) $selected->id,
                'address' => (string) $selected->address,
                'created' => false,
                'matched' => true,
            ];
        }

        if ($lead->object_id && ($linked = ObjectPassport::findOne((int) $lead->object_id))) {
            return [
                'id' => (int) $linked->id,
                'address' => (string) $linked->address,
                'created' => false,
                'matched' => true,
            ];
        }

        $address = trim((string) $lead->address);
        if ($address === '') {
            return ['id' => null, 'address' => '', 'created' => false, 'matched' => false];
        }

        $existing = self::findByAddress($address, (string) ($lead->inn ?? ''));
        if ($existing !== null) {
            $lead->object_id = (int) $existing->id;

            return [
                'id' => (int) $existing->id,
                'address' => (string) $existing->address,
                'created' => false,
                'matched' => true,
            ];
        }

        $created = self::createFromLead($lead, $address);
        $lead->object_id = (int) $created->id;

        return [
            'id' => (int) $created->id,
            'address' => (string) $created->address,
            'created' => true,
            'matched' => false,
        ];
    }

    /** Привязать объект к проекту и к площадкам с тем же адресом. */
    public static function attachToProject(Project $project, int $objectId): void
    {
        $object = ObjectPassport::findOne($objectId);
        if (!$object) {
            return;
        }

        $changed = false;
        if (!$project->object_id) {
            $project->object_id = (int) $object->id;
            $changed = true;
        }

        $sites = is_array($project->sites) ? $project->sites : [];
        $key = self::addressKey($object->address);
        foreach ($sites as $index => $site) {
            if (!is_array($site) || !empty($site['object_id'])) {
                continue;
            }
            if ($key === '' || self::addressKey($site['address'] ?? '') !== $key) {
                continue;
            }
            $sites[$index]['object_id'] = (string) $object->id;
            $changed = true;
        }
        if ($changed) {
            $project->sites = $sites;
        }
    }

    /**
     * Ключ адреса для сравнения: регистр, «ё», пунктуация и лишние пробелы не
     * должны превращать один объект в два.
     */
    public static function addressKey(?string $address): string
    {
        $value = mb_strtolower(trim((string) $address));
        if ($value === '') {
            return '';
        }
        $value = str_replace('ё', 'е', $value);
        $value = preg_replace('/[^\p{L}\p{N}]+/u', ' ', $value) ?? '';

        return trim(preg_replace('/\s+/u', ' ', $value) ?? '');
    }

    private static function findByAddress(string $address, string $inn): ?ObjectPassport
    {
        $key = self::addressKey($address);
        if ($key === '') {
            return null;
        }

        $inn = trim($inn);
        /** @var ObjectPassport[] $candidates */
        $candidates = ObjectPassport::find()
            ->where(['not', ['status' => 'archived']])
            ->orderBy(['id' => SORT_DESC])
            ->limit(1000)
            ->all();

        $fallback = null;
        foreach ($candidates as $candidate) {
            if (self::addressKey($candidate->address) !== $key) {
                continue;
            }
            if ($inn !== '' && trim((string) $candidate->client_inn) === $inn) {
                return $candidate;
            }
            $fallback ??= $candidate;
        }

        return $fallback;
    }

    private static function createFromLead(Lead $lead, string $address): ObjectPassport
    {
        $object = new ObjectPassport();
        $object->address = $address;
        $object->client_id = (int) $lead->id;
        $object->client_name = trim((string) $lead->name) ?: null;
        $object->client_inn = trim((string) ($lead->inn ?? '')) ?: null;
        $object->status = 'lead_inspection';
        $object->verification_status = 'verified';
        $object->verification_source = 'LEAD_CONVERSION';
        $object->verified_at = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))
            ->format('Y-m-d H:i:s.uP');
        $object->verified_by_employee_id = self::currentEmployeeId();
        $object->verification_note = 'Объект создан при конвертации лида LD-'
            . str_pad((string) $lead->id, 4, '0', STR_PAD_LEFT);

        if (!$object->save()) {
            throw new \RuntimeException(
                'Не удалось создать объект по лиду: ' . implode('; ', $object->getFirstErrors())
            );
        }

        return $object;
    }

    private static function currentEmployeeId(): ?int
    {
        try {
            $user = AuthenticationService::currentUser();
            $employee = Employee::findOne(['user_id' => $user->id]);
            return $employee ? (int) $employee->id : null;
        } catch (\Throwable $error) {
            Yii::warning('Object passport author is unknown', __METHOD__);
            return null;
        }
    }
}
