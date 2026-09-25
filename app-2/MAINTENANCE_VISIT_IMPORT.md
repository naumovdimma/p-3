# Maintenance visit data contract

The object maintenance form stores visit answers in `maintenance_visit.data`, a JSON object. The form changes do not require a database migration: the column is already text-backed JSON and accepts additional keys. Each object has one incremental maintenance visit; updates should merge the supplied values into that visit rather than create a new visit for each service date.

## Fixed equipment values

- `to_apu_equipment`: `БУУ-02`, `БУУ-3`, `БАО-60`, `БАО-300`, or `Клон`.
- `to_rspi_equipment`: `РСПИ исп.2`, `РСПИ исп.2Т`, or `БМС-VT`.

Unknown existing/imported equipment values remain visible in the selector so older or externally supplied records are not discarded.

## APУ

Checkbox-like values accept JSON booleans. The UI also reads legacy strings such as `Да`, `true`, and `1`.

```json
{
  "to_apu_equipment": "БУУ-02",
  "to_apu_main_channel_enabled": true,
  "to_apu_main_channel_ip": "192.0.2.10",
  "to_apu_main_channel_owner": "Дисайдер",
  "to_apu_backup_channel_enabled": false,
  "to_apu_backup_channel_ip": "",
  "to_apu_backup_channel_owner": "",
  "to_apu_wipe": true,
  "to_apu_configs": true,
  "to_apu_signal": false,
  "to_apu_comment": "Причина, по которой сигнал не прошёл",
  "to_apu_photos": ["Фото после работ.jpg"]
}
```

Channel IP and owner fields are shown only when their channel is selected. The signal comment is shown only when `to_apu_signal` is false. APУ photos can be attached independently of that checkbox. `Дисайдер` is the owner value confirmed by the supplied examples; other imported owner values are kept visible and are not rewritten.

## РСПИ

Work selections use booleans: `to_rspi_fire`, `to_rspi_tandem`, `to_rspi_ktso`, `to_rspi_regulation`, `to_rspi_wipe`, `to_rspi_activation`, and `to_rspi_battery`. `to_rspi_station_number` is text. The activation attachment area is shown when `to_rspi_activation` is true.

When the personal cabinet is unavailable, send `to_rspi_lk_not_working: true` and set both `to_rspi_logs` and `to_rspi_log_seconds` to `Не работает ЛК`. The form derives the unavailable state from that text too, so older/external payloads with the two text values remain readable even if the boolean flag is absent.

## Attachments

`to_apu_photos`, `to_rspi_files`, and `closing_files` in the JSON are filename/display metadata only. File bytes and downloadable paths belong to `file` records linked with `entity_type: maintenance_visit` and the visit's `entity_id`. Use category `ТО АПУ` for APУ work photos, `ТО РСПИ` for RSPI activation evidence, and `Журналы и закрытие` for closing documents. Do not treat a client-supplied file name or URL as an uploaded file record.
