# Хабр, vc.ru и Forbes → TimesFrame

Публичные карточки заголовков для циферблата Divoom TimesFrame. Компьютер пользователя может быть выключен: GitHub Actions раз в 15 минут читает RSS и публикует ленту на GitHub Pages.

Адрес картинки для устройства (не длиннее 51 байта):

`https://mkomissarov.github.io/hd/n.gif`

Исходная лента:

`https://mkomissarov.github.io/habr-divoom-feed/habr.json`

Заголовки чередуются: Хабр, vc.ru, Forbes. Каждая карточка содержит логотип источника и полный текст заголовка без обрезки. TimesFrame показывает карточки как сменяющиеся кадры GIF, без бегущей строки.

Локальная сборка:

```bash
node scripts/build-feed.mjs
python scripts/render-cards.py
```
