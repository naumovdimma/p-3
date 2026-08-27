<?php

namespace backend\controllers;

use Yii;
use yii\web\Controller;
use yii\web\Response;

/**
 * Прокси к публичным данным ЕИС (zakupki.gov.ru).
 * Браузер не может обращаться к zakupki.gov.ru напрямую (нет CORS),
 * поэтому запрос идёт через бэкенд, HTML разбирается best-effort.
 */
class EisController extends Controller
{
    public $enableCsrfValidation = false;

    private const VIEWS = [
        'https://zakupki.gov.ru/epz/order/notice/ea44/view/common-info.html?regNumber=%s',
        'https://zakupki.gov.ru/epz/order/notice/ok504/view/common-info.html?regNumber=%s',
        'https://zakupki.gov.ru/epz/order/notice/notice223/view/common-info.html?regNumber=%s',
    ];

    public function beforeAction($action): bool
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $origin = Yii::$app->request->headers->get('Origin');
        $allowed = Yii::$app->params['corsAllowedOrigins'] ?? [];
        if ($origin !== null && (in_array('*', $allowed, true) || in_array($origin, $allowed, true))) {
            Yii::$app->response->headers->set('Access-Control-Allow-Origin', $origin);
            Yii::$app->response->headers->set('Vary', 'Origin');
        }
        Yii::$app->response->headers->set('Access-Control-Allow-Methods', 'GET, OPTIONS');
        Yii::$app->response->headers->set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

        return parent::beforeAction($action);
    }

    public function actionLookup(): array
    {
        $number = preg_replace('/[^0-9]/', '', (string) Yii::$app->request->get('number', ''));

        if ($number === '' || strlen($number) < 9) {
            Yii::$app->response->statusCode = 400;
            return ['ok' => false, 'error' => 'Некорректный номер закупки'];
        }

        foreach (self::VIEWS as $tpl) {
            $url = sprintf($tpl, $number);
            $html = $this->fetch($url);
            if ($html === null || stripos($html, 'common-info') === false) {
                continue;
            }

            $data = $this->parse($html);
            if (($data['title'] ?? '') === '' && ($data['customer'] ?? '') === '') {
                continue;
            }

            $data['reg_number'] = $number;
            $data['url'] = $url;

            return ['ok' => true, 'data' => $data];
        }

        Yii::$app->response->statusCode = 404;
        return [
            'ok' => false,
            'error' => 'Закупка не найдена в открытых данных ЕИС',
            'url' => sprintf('https://zakupki.gov.ru/epz/order/extendedsearch/results.html?searchString=%s', $number),
        ];
    }

    private function fetch(string $url): ?string
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; R3GroupCRM/1.0)',
            CURLOPT_HTTPHEADER => ['Accept-Language: ru-RU,ru;q=0.9'],
        ]);
        $body = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if (!is_string($body) || $code >= 400) {
            return null;
        }

        return $body;
    }

    private function parse(string $html): array
    {
        return [
            'title' => $this->sectionValue($html, ['Объект закупки', 'Наименование объекта закупки']),
            'customer' => $this->sectionValue($html, ['Наименование заказчика', 'Заказчик']),
            'customer_inn' => $this->sectionValue($html, ['ИНН']),
            'price_start' => $this->money($this->sectionValue($html, [
                'Начальная (максимальная) цена контракта',
                'Начальная (максимальная) цена договора',
                'Начальная цена',
            ])),
            'bid_security' => $this->money($this->sectionValue($html, [
                'Размер обеспечения заявки',
                'Размер обеспечения заявок',
            ])),
            'contract_security' => $this->money($this->sectionValue($html, [
                'Размер обеспечения исполнения контракта',
            ])),
            'submission_deadline' => $this->date($this->sectionValue($html, [
                'Дата и время окончания срока подачи заявок',
                'Дата и время окончания подачи заявок',
                'Окончание подачи заявок',
            ])),
            'status' => $this->sectionValue($html, ['Этап закупки', 'Статус закупки']),
            'law' => $this->sectionValue($html, ['Способ определения поставщика', 'Способ проведения закупки']),
        ];
    }

    /** Ищет в HTML блок с подписью и возвращает следующий текстовый узел. */
    private function sectionValue(string $html, array $labels): string
    {
        $text = $this->plain($html);

        foreach ($labels as $label) {
            $pos = mb_stripos($text, $label);
            if ($pos === false) {
                continue;
            }
            $chunk = trim(mb_substr($text, $pos + mb_strlen($label), 300));
            $chunk = ltrim($chunk, " \t:•|");
            $value = trim(explode('|', $chunk)[0]);
            if ($value !== '') {
                return mb_substr($value, 0, 250);
            }
        }

        return '';
    }

    private function plain(string $html): string
    {
        $html = preg_replace('#<(script|style)\b.*?</\1>#is', ' ', $html) ?? $html;
        $html = preg_replace('#<(br|/tr|/div|/p|/td|/span)[^>]*>#i', ' | ', $html) ?? $html;
        $text = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = str_replace("\xc2\xa0", ' ', $text);

        return preg_replace('/[ \t]{2,}|\r|\n/u', ' ', $text) ?? $text;
    }

    private function money(string $raw): ?float
    {
        if ($raw === '') {
            return null;
        }
        if (!preg_match('/([0-9][0-9 \x{00a0}]*(?:[.,][0-9]{1,2})?)/u', $raw, $m)) {
            return null;
        }
        $num = str_replace([' ', "\xc2\xa0"], '', $m[1]);
        $num = str_replace(',', '.', $num);

        return is_numeric($num) ? (float) $num : null;
    }

    private function date(string $raw): ?string
    {
        if (preg_match('/(\d{2})\.(\d{2})\.(\d{4})/', $raw, $m)) {
            return sprintf('%s-%s-%s', $m[3], $m[2], $m[1]);
        }

        return null;
    }
}
