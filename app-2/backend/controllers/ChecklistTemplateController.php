<?php
namespace backend\controllers;
use backend\models\ChecklistTemplate;
use backend\models\ChecklistItem;
use Yii;
use yii\db\Transaction;
use yii\web\BadRequestHttpException;

class ChecklistTemplateController extends PublishedCatalogController
{
    public $modelClass = ChecklistTemplate::class;

    public function actions(): array
    {
        $actions = parent::actions();
        unset($actions['delete']);
        return $actions;
    }

    /** Atomically replace one system template and its child items. */
    public function actionUpsert(): array
    {
        $payload = Yii::$app->request->bodyParams;
        $system = trim((string)($payload['system'] ?? ''));
        $name = trim((string)($payload['name'] ?? ''));
        $items = $payload['items'] ?? [];
        if ($system === '' || $name === '' || !is_array($items)) {
            throw new BadRequestHttpException('Некорректный шаблон чек-листа');
        }

        $transaction = Yii::$app->db->beginTransaction(Transaction::SERIALIZABLE);
        try {
            $templates = ChecklistTemplate::find()->where(['system' => $system])
                ->orderBy(['updated_at' => SORT_DESC, 'id' => SORT_DESC])->all();
            $template = $templates[0] ?? null;
            if (!$template) {
                $template = new ChecklistTemplate();
                $template->status = 'draft';
            }
            $template->name = $name;
            $template->system = $system;
            if (!$template->save()) {
                throw new BadRequestHttpException($template->getErrorSummary(true));
            }

            // Consolidate duplicates produced by the old fire-and-forget client.
            foreach (array_slice($templates, 1) as $duplicate) {
                $duplicate->delete();
            }

            ChecklistItem::deleteAll(['template_id' => $template->id]);
            foreach (array_values($items) as $sortOrder => $itemData) {
                if (!is_array($itemData) || trim((string)($itemData['title'] ?? '')) === '') {
                    throw new BadRequestHttpException('Каждый пункт должен иметь название');
                }
                $item = new ChecklistItem([
                    'template_id' => $template->id,
                    'title' => trim((string)$itemData['title']),
                    'sort_order' => $sortOrder,
                    'status' => $template->status,
                    'hidden_works' => !empty($itemData['hidden_works']),
                    'requires_photo' => !empty($itemData['requires_photo']),
                    'requires_serial' => !empty($itemData['requires_serial']),
                ]);
                if (!$item->save()) {
                    throw new BadRequestHttpException($item->getErrorSummary(true));
                }
            }
            $transaction->commit();
            $template->refresh();
            return $template->toArray([], ['items']);
        } catch (\Throwable $e) {
            if ($transaction->isActive) $transaction->rollBack();
            throw $e;
        }
    }

    public function actionDelete($id): \yii\web\Response
    {
        $template = ChecklistTemplate::findOne($id);
        if (!$template) throw new \yii\web\NotFoundHttpException('Шаблон не найден');
        // Remove any legacy duplicate rows for the same system as well.
        ChecklistTemplate::deleteAll(['system' => $template->system]);
        Yii::$app->response->statusCode = 204;
        return Yii::$app->response;
    }
}
