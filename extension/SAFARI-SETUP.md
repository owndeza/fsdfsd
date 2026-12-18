# World Chess Assistant — Safari/iPhone подготовка

В этой папке находится копия проверенной сборки `v3.0.6` для упаковки в Safari Web Extension.

## Важно

- Chrome на iPhone не поддерживает установку обычных Chrome Extensions.
- Safari на iPhone поддерживает Web Extensions с iOS 15+, но расширение должно быть встроено в iOS-приложение и подписано через Xcode.
- ZIP нельзя открыть на iPhone как расширение. Нужен Mac с Xcode; для установки на физическое устройство нужна учётная запись Apple Developer.

## Упаковка на Mac

1. Скопируйте эту папку на Mac.
2. Установите Xcode и откройте Terminal.
3. Выполните:

   ```bash
   xcrun safari-web-extension-converter \
     "/path/to/worldchess-safari-extension-v1.0.0" \
     --ios \
     --project-location "/path/to/WorldChessSafari"
   ```

4. Откройте созданный `.xcodeproj`, выберите iOS target, укажите Team/Bundle Identifier и нажмите Run.
5. На iPhone включите расширение: **Settings → Safari → Extensions → World Chess Assistant**.

## Проверка

Открывайте только учебные/не рейтинговые партии. Расширение показывает локальный анализ и стрелку, но не делает ходы автоматически.

## Ограничение текущего переноса

В сборке используется Chrome MV3 `offscreen` service worker. Safari converter перенесёт файлы расширения, но Xcode/Safari может потребовать отдельной адаптации фонового движка, если конкретная версия Safari не поддержит `offscreen`. В таком случае движок нужно перенести в обычный Web Worker внутри extension page; это следующий шаг после первой сборки на Mac.
