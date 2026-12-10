<?php

namespace backend\services;

/** CAD detail contract and labelled few-shot references; never output these reference coordinates as detections. */
final class BtiCadObjects
{
    public static function examples(): array
    {
        $examples = [
            'wall-window' => [['type' => 'wall', 'from' => ['x' => 7, 'y' => 36], 'to' => ['x' => 100, 'y' => 36], 'thickness' => 27,
                'openings' => [['type' => 'opening', 'start' => 0.12, 'end' => 0.73, 'kind' => 'window']]]],
            'columns-text' => [
                ['type' => 'text', 'value' => '9.93', 'x' => 172, 'y' => 24, 'width' => 24, 'height' => 13, 'rotation' => 0],
                ['type' => 'circle', 'center' => ['x' => 28, 'y' => 36], 'radius' => 7, 'layer' => 'COLUMNS'],
            ],
            'curved-detail' => [
                ['type' => 'arc', 'center' => ['x' => 32, 'y' => 33], 'radius' => 7.2, 'startAngle' => 90, 'endAngle' => 270, 'layer' => 'DETAILS'],
                ['type' => 'circle', 'center' => ['x' => 32, 'y' => 33], 'radius' => 2.65, 'layer' => 'DETAILS'],
            ],
        ];
        $content = [];
        foreach ($examples as $name => $objects) {
            $content[] = ['type' => 'input_text', 'text' => 'Reference crop (3× enlarged for visibility; coordinates below are relative to the un-enlarged crop). Example JSON: ' . json_encode($objects, JSON_THROW_ON_ERROR)];
            $content[] = ['type' => 'input_image', 'detail' => 'high', 'image_url' => 'data:image/jpeg;base64,' . base64_encode(file_get_contents(__DIR__ . "/bti-examples/$name.jpg"))];
        }
        return $content;
    }

    public static function validate(mixed $objects, int $width, int $height): array
    {
        $result = [];
        $number = static fn ($v): bool => (is_float($v) || is_int($v)) && is_finite((float) $v);
        $point = static fn ($p): bool => is_array($p) && $number($p['x'] ?? null) && $number($p['y'] ?? null)
            && $p['x'] >= 0 && $p['x'] <= $width && $p['y'] >= 0 && $p['y'] <= $height;
        foreach (array_slice(is_array($objects) ? $objects : [], 0, 1000) as $object) {
            if (!is_array($object)) continue;
            $type = $object['type'] ?? null;
            $layer = $object['layer'] ?? null;
            if ($type === 'line' && in_array($layer, ['DETAILS', 'OPENINGS'], true)
                && $point($object['from'] ?? null) && $point($object['to'] ?? null)) {
                $length = hypot($object['to']['x'] - $object['from']['x'], $object['to']['y'] - $object['from']['y']);
                if ($length < 1) continue;
                $dash = $object['dash'] ?? null;
                if ($dash !== null && (!is_array($dash) || !$number($dash['ink'] ?? null) || !$number($dash['gap'] ?? null)
                    || min($dash['ink'], $dash['gap']) < 1 || $length < 2 * $dash['ink'] + $dash['gap'])) continue;
                $result[] = array_intersect_key($object, array_flip(['type', 'layer', 'from', 'to', 'dash'])) + ['dash' => null];
                continue;
            }
            $layers = match ($type) {
                'arc' => ['DETAILS', 'OPENINGS', 'WALLS'],
                'circle' => ['DETAILS', 'COLUMNS'],
                default => [],
            };
            if (!in_array($layer, $layers, true) || !$point($object['center'] ?? null)
                || !$number($object['radius'] ?? null) || $object['radius'] < 1 || $object['radius'] > hypot($width, $height)) continue;
            if ($type === 'arc') {
                $start = $object['startAngle'] ?? null;
                $end = $object['endAngle'] ?? null;
                if (!$number($start) || !$number($end) || min($start, $end) < 0 || max($start, $end) > 360
                    || abs($end - $start) < 0.01 || abs($end - $start) > 359.99) continue;
            } else {
                ['x' => $x, 'y' => $y] = $object['center'];
                if ($object['radius'] > min($x, $y, $width - $x, $height - $y)) continue;
            }
            $result[] = array_intersect_key($object, array_flip(['type', 'layer', 'center', 'radius', 'startAngle', 'endAngle']));
        }
        return array_values(array_unique($result, SORT_REGULAR));
    }
}
