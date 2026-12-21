# Android: TWA-сборка (Trusted Web Activity)

Второй Android-клиент рядом с WebView-оболочкой из `android/`. Пакет `dev.drull.dustbelt.twa`
(WebView-клиент: `dev.drull.dustbelt`), ставятся на телефон одновременно.

TWA открывает игру в Chrome без интерфейса браузера: это та же PWA с https://drull755.github.io/web-js-rpg/,
со своим service worker, кэшем и хранилищем Chrome. Нужен установленный Chrome (или другой браузер с поддержкой TWA).

## Как собрано

Вручную, без Bubblewrap: тонкий Gradle-проект `android-twa/` на библиотеке
`com.google.androidbrowserhelper:androidbrowserhelper` (`LauncherActivity`). Параметры лежат в
`android-twa/app/src/main/AndroidManifest.xml` (meta-data): URL, `sticky-immersive`, ориентация `landscape`,
цвета системных панелей и splash (`res/drawable-nodpi/splash.png` на фоне `#1A1612`).
Адрес игры и домен для App Links задаются в `app/build.gradle.kts` (`manifestPlaceholders`).

## Сборка

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
cd android-twa && ./gradlew assembleDebug assembleRelease
```

- `app/build/outputs/apk/debug/app-debug.apk`
- `app/build/outputs/apk/release/app-release.apk`

Обе сборки подписаны одним локальным ключом `android-twa/dustbelt-twa.jks`; пароли лежат в
`android-twa/keystore.properties`. Оба файла в `.gitignore` и в репозиторий не попадают.
Потеряете их, придётся создать новый ключ и заново сгенерировать `assetlinks.json` (отпечаток изменится).
Для Google Play нужен отдельный upload-ключ (или Play App Signing), сейчас не готовим.

Если на машине нет `keystore.properties`, создайте ключ:

```bash
cd android-twa
keytool -genkeypair -keystore dustbelt-twa.jks -alias dustbelt -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Dust Belt TWA, O=drull755, C=UA"
printf 'storeFile=dustbelt-twa.jks\nstorePassword=...\nkeyAlias=dustbelt\nkeyPassword=...\n' > keystore.properties
keytool -list -v -keystore dustbelt-twa.jks -alias dustbelt | grep SHA256   # в assetlinks.json
```

## Установка

```bash
adb install -r android-twa/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n dev.drull.dustbelt.twa/com.google.androidbrowserhelper.trusted.LauncherActivity
```

## Digital Asset Links (убрать адресную строку)

Чтобы Chrome показал игру на весь экран без адресной строки, он проверяет, что домен «доверяет» приложению:
запрашивает `https://drull755.github.io/.well-known/assetlinks.json`. Домен здесь `drull755.github.io`,
а не `drull755.github.io/web-js-rpg/`: файл должен лежать в корне домена. Project site `web-js-rpg` отдаёт только
путь `/web-js-rpg/…`, поэтому корень ему недоступен. Нужен user site: отдельный репозиторий `drull755.github.io`.

Готовый файл: `android-twa/assetlinks.json` (отпечаток SHA-256 ключа `dustbelt-twa.jks`).

Что сделать вам (я репозитории не создаю и ничего не публикую):

1. На GitHub создайте публичный репозиторий `drull755/drull755.github.io`.
2. Положите в него `.well-known/assetlinks.json` (содержимое `android-twa/assetlinks.json`) и пустой файл `.nojekyll`
   в корне. Без `.nojekyll` Jekyll игнорирует каталоги с точкой, и файл не отдастся.
3. В Settings → Pages выберите Deploy from a branch → `main` / root (в пустом репозитории достаточно любого файла,
   например `index.html`).
4. Проверьте: `curl -s https://drull755.github.io/.well-known/assetlinks.json` вернёт JSON, Content-Type — `application/json`.
5. На телефоне полностью остановите Chrome (Настройки → Приложения → Chrome → Остановить) и переустановите/перезапустите
   TWA: Chrome кэширует результат проверки. Для отладки можно также включить `chrome://flags` →
   «Enable command line on non-rooted devices» и использовать `--disable-digital-asset-link-verification-for-url`,
   но для постоянной работы нужен именно файл.

Если после правок ключа отпечаток изменился, обновите `sha256_cert_fingerprints`. Можно перечислить несколько ключей.

**Без этого шага TWA работает**: игра открывается и работает, но Chrome показывает сверху полоску с адресом
(режим Custom Tab). Полноэкранный режим из манифеста и immersive применяются только после успешной проверки.

## Проверка PWA

В манифесте (генерируется в `vite.config.ts`) заданы: `name`, `short_name`, `id`, `start_url` и `scope` = `/web-js-rpg/`,
`display: fullscreen`, `orientation: landscape`, `theme_color`/`background_color` `#1a1612`, иконки 192 и 512 (`any`)
и 512 (`maskable`). Иконка — центральный мотив на сплошном фоне, лежит внутри безопасной зоны маскируемой иконки.
Service worker (Workbox `generateSW`) прекэширует сборку и отдаёт `index.html` для навигации офлайн.
Регистрация SW с `registerType: 'prompt'`.

## TWA и WebView-клиент: сравнение

| | TWA (`dev.drull.dustbelt.twa`) | WebView (`dev.drull.dustbelt`) |
|---|---|---|
| Движок | Chrome, актуальный, обновляется отдельно | System WebView |
| Кэш | Управляет Chrome; обновления через service worker (prompt при новой версии); сбросить можно только в настройках Chrome/приложения | Сбрасывается при каждом старте: всегда свежая версия, но каждый запуск грузит сеть |
| Офлайн | Работает после первой загрузки (SW) | Нужна сеть при каждом запуске (экран «Нет связи») |
| «Назад» | Системная история Chrome; игра получает `popstate`, при пустой истории TWA закрывается | Явно передаётся в `history.back()`, поведение под контролем клиента |
| Без адресной строки | Только после assetlinks на `drull755.github.io` | Всегда |
| Зависимости | Нужен Chrome | Нужен System WebView (есть везде) |
| Код клиента | Конфигурация, почти без кода | Kotlin, полный контроль (окно, кэш, ошибки сети) |
