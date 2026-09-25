<?php

namespace backend\services;

use backend\models\ObjectPassport;
use Yii;
use yii\web\BadRequestHttpException;
use yii\web\NotFoundHttpException;

/** Persistence for contact-level maintenance integration updates. */
final class MaintenanceContactIntegrationService
{
    /**
     * Apply contact-level changes without replacing the rest of the object's
     * contacts. The object-row lock serializes this with other contact and
     * maintenance writes for the same object.
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public static function update(int $objectId, array $payload): array
    {
        [$upserts, $removeIds] = self::validateChanges($payload);
        $db = Yii::$app->db;
        $transaction = $db->beginTransaction();

        try {
            $lockedObjectId = $db->createCommand(
                'SELECT id FROM {{%object_passport}} WHERE id = :object_id FOR UPDATE',
                [':object_id' => $objectId]
            )->queryScalar();
            if ($lockedObjectId === false || $lockedObjectId === null) {
                throw new NotFoundHttpException('Объект CRM не найден');
            }

            $object = ObjectPassport::findOne((int) $lockedObjectId);
            if (!$object) {
                throw new NotFoundHttpException('Объект CRM не найден');
            }

            $existingContacts = is_array($object->contacts_on_site) ? $object->contacts_on_site : [];
            $object->contacts_on_site = self::applyChanges($existingContacts, $upserts, $removeIds);
            if (!$object->save(false, ['contacts_on_site'])) {
                throw new \RuntimeException('Unable to save object contacts');
            }

            $result = [
                'ok' => true,
                'crm_object_id' => (int) $object->id,
                'contact' => $object->contacts_on_site,
            ];
            $transaction->commit();
            return $result;
        } catch (\Throwable $error) {
            if ($transaction->isActive) {
                $transaction->rollBack();
            }
            if ($error instanceof \yii\web\HttpException) {
                throw $error;
            }
            Yii::error('Maintenance contact update failed: ' . get_class($error), __METHOD__);
            throw new \yii\web\ServerErrorHttpException('Не удалось обновить контакты объекта');
        }
    }

    /** @return array{0: array<int, array<string, mixed>>, 1: array<int, string>} */
    private static function validateChanges(array $payload): array
    {
        $unknownKeys = array_diff(array_keys($payload), ['upsert', 'remove_ids']);
        if ($unknownKeys) {
            throw new BadRequestHttpException('В запросе есть неизвестные поля');
        }

        $upserts = $payload['upsert'] ?? [];
        $removeIds = $payload['remove_ids'] ?? [];
        if (!is_array($upserts) || !array_is_list($upserts) || !is_array($removeIds) || !array_is_list($removeIds)) {
            throw new BadRequestHttpException('upsert и remove_ids должны быть массивами');
        }
        if (count($upserts) > 100 || count($removeIds) > 100 || (!$upserts && !$removeIds)) {
            throw new BadRequestHttpException('Укажите хотя бы одно изменение и не более 100 операций каждого типа');
        }

        $validatedUpserts = [];
        $upsertIds = [];
        $allowedContactFields = ['id', 'name', 'role', 'phone', 'email'];
        $fieldMaxLengths = ['name' => 255, 'role' => 255, 'phone' => 100, 'email' => 255];
        foreach ($upserts as $contact) {
            if (!is_array($contact) || $contact === [] || array_is_list($contact)) {
                throw new BadRequestHttpException('Каждый элемент upsert должен быть объектом контакта');
            }
            if (array_diff(array_keys($contact), $allowedContactFields)) {
                throw new BadRequestHttpException('В контакте есть неизвестные поля');
            }

            $contactId = $contact['id'] ?? null;
            if (!is_string($contactId) || !preg_match('/^[A-Za-z0-9_.:-]{1,128}$/', $contactId)) {
                throw new BadRequestHttpException('Укажите корректный id контакта');
            }
            if (count($contact) < 2 || isset($upsertIds[$contactId])) {
                throw new BadRequestHttpException('Для контакта укажите изменяемое поле; id не должен повторяться');
            }

            foreach ($fieldMaxLengths as $field => $maxLength) {
                if (!array_key_exists($field, $contact)) {
                    continue;
                }
                $value = $contact[$field];
                if ($value !== null && (!is_string($value) || strlen($value) > $maxLength)) {
                    throw new BadRequestHttpException('Некорректное значение поля контакта: ' . $field);
                }
            }

            $upsertIds[$contactId] = true;
            $validatedUpserts[] = $contact;
        }

        $validatedRemoveIds = [];
        foreach ($removeIds as $contactId) {
            if (!is_string($contactId) || !preg_match('/^[A-Za-z0-9_.:-]{1,128}$/', $contactId)) {
                throw new BadRequestHttpException('Укажите корректный id контакта для удаления');
            }
            if (isset($upsertIds[$contactId]) || in_array($contactId, $validatedRemoveIds, true)) {
                throw new BadRequestHttpException('ID контакта не должен повторяться между операциями');
            }
            $validatedRemoveIds[] = $contactId;
        }

        return [$validatedUpserts, $validatedRemoveIds];
    }

    /** @param array<int, mixed> $contacts @param array<int, array<string, mixed>> $upserts @param array<int, string> $removeIds */
    private static function applyChanges(array $contacts, array $upserts, array $removeIds): array
    {
        $removeSet = array_fill_keys($removeIds, true);
        $result = [];
        $contactIndexes = [];
        foreach ($contacts as $contact) {
            if (!is_array($contact)) {
                $result[] = $contact;
                continue;
            }
            $contactId = isset($contact['id']) && is_string($contact['id']) ? $contact['id'] : null;
            if ($contactId !== null && isset($removeSet[$contactId])) {
                continue;
            }
            if ($contactId !== null) {
                $contactIndexes[$contactId] = count($result);
            }
            $result[] = $contact;
        }

        foreach ($upserts as $patch) {
            $contactId = (string) $patch['id'];
            if (array_key_exists($contactId, $contactIndexes)) {
                $index = $contactIndexes[$contactId];
                $result[$index] = array_replace($result[$index], $patch);
                continue;
            }
            $contactIndexes[$contactId] = count($result);
            $result[] = $patch;
        }

        return array_values($result);
    }
}
