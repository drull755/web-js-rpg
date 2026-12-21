# Пыльный пояс: Android-клиент

Тонкая оболочка: одна Activity с полноэкранным WebView, который открывает
https://drull755.github.io/web-js-rpg/index.html. Альбомная ориентация, immersive fullscreen,
экран не гаснет. «Назад» передаётся игре: если сверху лежит её запись истории
(`history.state.dustBelt`), клиент вызывает `history.back()` из JS, и игра получает `popstate`.
Иначе работает обычная история WebView, а без неё срабатывает системное поведение. `window.close()`
из игры закрывает приложение.

При каждом запуске приложения сбрасываются HTTP-кэш, Cache Storage и регистрации service worker,
поэтому всегда грузится свежая версия с Pages. Сохранения (IndexedDB) и localStorage остаются.
Чистку делает локальная страница `https://drull755.github.io/__dustbelt_boot__.html`: её отдаёт сам
клиент через `shouldInterceptRequest`, путь лежит вне scope SW. Затем она уходит на игру через `location.replace`.
Без сети показывается экран «Нет связи» с кнопкой «Повторить».

Импорт и экспорт сохранений. `<input type=file>` открывает системный выбор файла (`ACTION_OPEN_DOCUMENT`)
без фильтра по типу, потому что у `.sav` нет MIME. Экспорт идёт через мост: игра вызывает
`DustBeltApp.saveFile(fileName, base64)`, клиент открывает «Сохранить как» (`ACTION_CREATE_DOCUMENT`,
по умолчанию в «Загрузках») и пишет файл. Результат показывается тостом.

## Что нужно

- JDK 17+ (подойдёт JBR из Android Studio: `/Applications/Android Studio.app/Contents/jbr/Contents/Home`);
- Android SDK с platform 36 (`ANDROID_HOME` или `sdk.dir` в `local.properties`);
- `adb` (platform-tools).

## Сборка

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools   # или ~/Library/Android/sdk
./gradlew assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`.

## Установка на телефон

Включите на телефоне «Отладку по USB», подключите кабель и подтвердите запрос на экране.

```bash
adb devices                                   # устройство должно быть в состоянии device
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n dev.drull.dustbelt/.MainActivity
adb logcat -s DustBelt                        # логи оболочки и console.* страницы
```

Или одной командой: `./gradlew installDebug`.

В debug-сборке включена отладка WebView: страницу можно открыть в `chrome://inspect` на компьютере.
