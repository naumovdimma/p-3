<?php

namespace backend\controllers;

use backend\models\CatalogPriceItem;
use backend\services\AuthorizationService;
use Yii;
use yii\db\IntegrityException;
use yii\web\NotFoundHttpException;
use yii\web\UnprocessableEntityHttpException;

class CatalogPriceItemController extends BaseApiController
{
    /** Category of positions that the КП constructor created. */
    private const CP_CATEGORY = 'price-from-cp';

    public $modelClass = CatalogPriceItem::class;

    public function actions(): array
    {
        $actions = parent::actions();
        $actions['index']['prepareDataProvider'] = [$this, 'prepareDataProvider'];
        return $actions;
    }

    public function prepareDataProvider(): \yii\data\ActiveDataProvider
    {
        $query = CatalogPriceItem::find();
        $role = Yii::$app->params['currentUserRole'] ?? null;
        // Only the existing managing roles can inspect drafts and archived items.
        if (!in_array($role, AuthorizationService::CATALOG_MANAGERS, true)) {
            $query->andWhere(['status' => 'published']);
        } elseif (($status = Yii::$app->request->get('status'))) {
            $query->andWhere(['status' => $status]);
        }

        // "Из КП" lists positions added or changed from the CP constructor.
        if (Yii::$app->request->get('origin') === 'cp') {
            $query->andWhere(['not', ['cp_saved_at' => null]]);
            return new \yii\data\ActiveDataProvider([
                'query' => $query,
                'sort' => ['defaultOrder' => ['cp_saved_at' => SORT_DESC, 'id' => SORT_DESC]],
                'pagination' => ['pageSize' => 500],
            ]);
        }

        if ($category = Yii::$app->request->get('category')) $query->andWhere(['category' => $category]);
        return new \yii\data\ActiveDataProvider([
            'query' => $query,
            'sort' => ['defaultOrder' => ['sort_order' => SORT_ASC, 'id' => SORT_ASC]],
            'pagination' => ['pageSize' => 500],
        ]);
    }

    /**
     * Creates a price position from a CP constructor line or updates the catalog
     * row it came from. The CP author decides which of the two happens; the API
     * only enforces that a position which does not exist yet is always created
     * in the "Из КП" section and immediately published, so the author can pick
     * it in the next proposal.
     */
    public function actionSaveFromCp()
    {
        $body = Yii::$app->request->getBodyParams();
        $mode = (string)($body['mode'] ?? 'create');
        if (!in_array($mode, ['create', 'update'], true)) {
            throw new UnprocessableEntityHttpException('Неизвестный режим сохранения позиции');
        }

        $name = trim((string)($body['name'] ?? ''));
        $unit = trim((string)($body['unit'] ?? ''));
        $rawPrice = $body['price'] ?? null;
        if ($name === '') {
            throw new UnprocessableEntityHttpException('Укажите название позиции');
        }
        if (!is_numeric($rawPrice) || (float)$rawPrice < 0) {
            throw new UnprocessableEntityHttpException('Укажите цену позиции');
        }
        $price = round((float)$rawPrice, 2);
        if ($unit === '') {
            $unit = 'комплект';
        }
        $vatNote = trim((string)($body['vat_note'] ?? ''));

        if ($mode === 'update') {
            $id = (int)($body['id'] ?? 0);
            $item = CatalogPriceItem::findOne($id);
            if (!$item) {
                throw new NotFoundHttpException('Позиция прайса не найдена');
            }
            $item->name = $name;
            $item->unit = $unit;
            $item->price = $price;
            if (array_key_exists('is_monthly', $body)) {
                $item->is_monthly = (bool)$body['is_monthly'];
            }
            if ($vatNote !== '') {
                $item->vat_note = $vatNote;
            }
            $item->cp_saved_at = date('Y-m-d H:i:s');
            $item->updated_at = date('Y-m-d H:i:s');
            if (!$item->save(false)) {
                throw new UnprocessableEntityHttpException('Не удалось сохранить позицию прайса');
            }
            return ['item' => $item, 'created' => false];
        }

        $attempts = 0;
        while (true) {
            $attempts += 1;
            $item = new CatalogPriceItem();
            $item->code = $this->nextCpCode();
            $item->name = $name;
            $item->category = self::CP_CATEGORY;
            $item->unit = $unit;
            $item->price = $price;
            $item->vat_note = $vatNote !== '' ? $vatNote : null;
            $item->status = 'published';
            $item->is_monthly = (bool)($body['is_monthly'] ?? false);
            $item->cp_saved_at = date('Y-m-d H:i:s');
            $item->sort_order = (int)CatalogPriceItem::find()->max('sort_order') + 1;
            try {
                if ($item->save(false)) {
                    return ['item' => $item, 'created' => true];
                }
            } catch (IntegrityException $e) {
                // A concurrent save could take the generated code first; retry
                // with the next free one instead of failing the author's action.
                if ($attempts >= 3) {
                    throw new UnprocessableEntityHttpException('Не удалось сохранить позицию прайса, повторите попытку');
                }
                continue;
            }
            throw new UnprocessableEntityHttpException('Не удалось сохранить позицию прайса');
        }
    }

    /** Sequential human-readable code for a position created from a CP. */
    private function nextCpCode(): string
    {
        $used = CatalogPriceItem::find()
            ->select('code')
            ->where(['like', 'code', 'cp-%', false])
            ->column();
        $max = 0;
        foreach ($used as $code) {
            if (preg_match('/^cp-(\d+)$/', (string)$code, $matches)) {
                $max = max($max, (int)$matches[1]);
            }
        }
        $next = $max + 1;
        while (CatalogPriceItem::find()->where(['code' => 'cp-' . $next])->exists()) {
            $next++;
        }
        return 'cp-' . $next;
    }
}
