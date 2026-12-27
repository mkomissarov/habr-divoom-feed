# Habr → TimesFrame feed

Публичный JSON для циферблата Divoom TimesFrame. Компьютер пользователя может быть выключен: GitHub Actions раз в 15 минут читает RSS Хабра и публикует файл на GitHub Pages.

Адрес для устройства:

`https://mkomissarov.github.io/habr-divoom-feed/habr.json`

Формат ответа совпадает с внешним запросом TimesFrame:

```json
{
  "AppName": "Хабр",
  "DispData": [
    { "AppTitle": "1", "AppData": "Заголовок статьи" }
  ]
}
```

Локальная сборка:

```bash
node scripts/build-feed.mjs
```
