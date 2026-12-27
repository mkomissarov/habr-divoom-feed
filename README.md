# Хабр и vc.ru → TimesFrame

Публичный JSON для циферблата Divoom TimesFrame. Компьютер пользователя может быть выключен: GitHub Actions раз в 15 минут читает RSS Хабра и vc.ru и публикует ленту на GitHub Pages.

Адрес для устройства:

`https://mkomissarov.github.io/habr-divoom-feed/habr.json`

Заголовки чередуются: Хабр, vc.ru, Хабр, vc.ru. Каждый элемент `DispData` — отдельный заголовок, чтобы TimesFrame мог прокручивать их по очереди.

Картинка строки с логотипом Хабра между новостями:

`https://mkomissarov.github.io/habr-divoom-feed/t.jpg`

Формат ответа совпадает с внешним запросом TimesFrame:

```json
{
  "AppName": "Хабр · vc.ru",
  "DispData": [
    { "AppTitle": "habr-1", "AppData": "Заголовок Хабра" },
    { "AppTitle": "vc-2", "AppData": "Заголовок vc.ru" }
  ]
}
```

Локальная сборка:

```bash
node scripts/build-feed.mjs
python scripts/render-ticker.py
```
