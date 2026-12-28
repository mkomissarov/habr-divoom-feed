# Хабр, vc.ru и Forbes → TimesFrame

Публичные карточки заголовков для циферблата Divoom TimesFrame. Компьютер пользователя может быть выключен: GitHub Actions раз в 15 минут читает RSS и публикует ленту на GitHub Pages.

Исходная лента:

`https://mkomissarov.github.io/habr-divoom-feed/habr.json`

Заголовки чередуются: Хабр, vc.ru, Forbes. Каждая карточка содержит логотип источника и полный текст заголовка без обрезки. Для TimesFrame карточки собираются в анимированный WebP `n.webp`: прошивка принимает JPEG/WebP/PNG и отклоняет GIF в слоте элемента. Сейчас устройство показывает локально загруженный `n.webp`. Внешний `image_addr` с GitHub Pages, Habr, CDN Divoom и httpbin на этом циферблате картинку не рисует.

В `habr.json` поле `AppName` содержит русский день недели, а первые две записи `DispData` — русское описание погоды и подпись влажности. Карточки заголовков эти служебные строки пропускают.

Локальная сборка:

```bash
node scripts/build-feed.mjs
python scripts/render-cards.py
```
