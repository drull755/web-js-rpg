package dev.drull.dustbelt

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.provider.DocumentsContract
import android.util.Base64
import android.webkit.ConsoleMessage
import android.webkit.ValueCallback
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ServiceWorkerController
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import java.io.ByteArrayInputStream

/**
 * Тонкий клиент: одна Activity с полноэкранным WebView, который открывает игру на GitHub Pages.
 *
 * Старт приложения (не пересоздание Activity) всегда идёт через «бутстрап»:
 *  1. webView.clearCache(true) — чистит HTTP-кэш;
 *  2. ServiceWorkerController с LOAD_NO_CACHE — запросы service worker идут мимо HTTP-кэша;
 *  3. на origin игры открывается локальная страница BOOT_URL, которая удаляет
 *     все Cache Storage и снимает регистрации service worker; IndexedDB и localStorage не трогаются;
 *  4. только после этого грузится сама игра (location.replace, чтобы бутстрап не остался в истории).
 */
class MainActivity : Activity() {

    companion object {
        private const val TAG = "DustBelt"
        private const val GAME_HOST = "drull755.github.io"
        private const val GAME_ORIGIN = "https://$GAME_HOST"
        private const val GAME_URL = "$GAME_ORIGIN/web-js-rpg/index.html"
        /**
         * Бутстрап-страница: её отдаёт сам клиент через shouldInterceptRequest, в сеть она не ходит.
         * Это настоящий https-документ на origin игры (там доступны caches и serviceWorker,
         * в отличие от loadDataWithBaseURL), а путь лежит вне scope service worker игры (/web-js-rpg/),
         * так что SW её не перехватывает.
         */
        private const val BOOT_URL = "$GAME_ORIGIN/__dustbelt_boot__.html"
        private const val BOOT_TIMEOUT_MS = 5_000L
        private const val REQUEST_PICK_FILE = 1001
        private const val REQUEST_SAVE_FILE = 1002

        /** true, если «Назад» передан игре через history.back(). */
        private const val BACK_JS =
            "(function(){try{if(history.length>1&&history.state&&history.state.dustBelt){history.back();return true}}catch(e){}return false})()"

        private const val CLOSE_HOOK_JS =
            "window.close=function(){try{DustBeltApp.close()}catch(e){}};"

        private val BOOT_HTML = """
            <!DOCTYPE html><html><head><meta charset="utf-8">
            <style>html,body{margin:0;height:100%;background:#1a1612}</style></head><body>
            <script>
            (async function () {
              var r = { caches: 0, sw: 0, errors: [] };
              try {
                if (self.caches) {
                  var keys = await caches.keys();
                  for (var i = 0; i < keys.length; i++) {
                    if (await caches.delete(keys[i])) r.caches++;
                  }
                }
              } catch (e) { r.errors.push('caches: ' + e); }
              try {
                if (navigator.serviceWorker) {
                  var regs = await navigator.serviceWorker.getRegistrations();
                  for (var j = 0; j < regs.length; j++) {
                    if (await regs[j].unregister()) r.sw++;
                  }
                }
              } catch (e) { r.errors.push('sw: ' + e); }
              DustBeltBoot.done(JSON.stringify(r));
              // replace, а не loadUrl: бутстрап-страница не должна остаться в истории.
              location.replace('$GAME_URL');
            })();
            </script></body></html>
        """.trimIndent()
    }

    private lateinit var webView: WebView
    private lateinit var errorView: View
    private val handler = Handler(Looper.getMainLooper())

    /** Идёт бутстрап: ждём от JS сигнала, что кэши очищены. */
    private var booting = false
    private var mainFrameFailed = false

    /** Колбэк открытого <input type=file>; его нужно закрыть всегда, иначе следующий выбор не откроется. */
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    /** Байты экспорта, ждущие, пока пользователь выберет, куда сохранить. */
    private var pendingSave: ByteArray? = null

    private val bootTimeout = Runnable {
        Log.w(TAG, "boot: cache cleanup timed out, loading game anyway")
        finishBoot()
        webView.evaluateJavascript("location.replace('$GAME_URL')", null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setupCutout()

        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(0x1a, 0x16, 0x12))
            isFocusable = true
            isFocusableInTouchMode = true
        }
        configureWebView(webView)

        errorView = buildErrorView()
        errorView.visibility = View.GONE

        val root = FrameLayout(this)
        root.addView(webView, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        root.addView(errorView, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        setContentView(root)
        hideSystemBars()

        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                OnBackInvokedCallback { handleBack() },
            )
        }

        val restored = savedInstanceState != null && webView.restoreState(savedInstanceState) != null
        if (restored) {
            Log.i(TAG, "restored WebView state, url=${webView.url}")
        } else {
            boot()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(view: WebView) {
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true            // localStorage / sessionStorage
            // IndexedDB в WebView включён всегда; устаревший databaseEnabled (WebSQL) не нужен.
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            textZoom = 100
            loadWithOverviewMode = false
            useWideViewPort = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
        }
        view.isVerticalScrollBarEnabled = false
        view.isHorizontalScrollBarEnabled = false
        view.overScrollMode = View.OVER_SCROLL_NEVER

        // Запросы service worker — всегда мимо HTTP-кэша.
        ServiceWorkerController.getInstance().serviceWorkerWebSettings.apply {
            cacheMode = WebSettings.LOAD_NO_CACHE
            allowContentAccess = false
            allowFileAccess = false
        }

        view.addJavascriptInterface(BootBridge(), "DustBeltBoot")
        view.addJavascriptInterface(AppBridge(), "DustBeltApp")
        view.webViewClient = GameWebViewClient()
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams,
            ): Boolean = showFileChooser(callback, params)

            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                val line = "console.${message.messageLevel().name.lowercase()}: ${message.message()} " +
                    "(${message.sourceId()}:${message.lineNumber()})"
                when (message.messageLevel()) {
                    ConsoleMessage.MessageLevel.ERROR -> Log.e(TAG, line)
                    ConsoleMessage.MessageLevel.WARNING -> Log.w(TAG, line)
                    else -> Log.i(TAG, line)
                }
                return true
            }
        }
    }

    // --- Бутстрап со сбросом кэша --------------------------------------------------------------

    private fun boot() {
        Log.i(TAG, "boot: clearing HTTP cache and service worker caches")
        mainFrameFailed = false
        errorView.visibility = View.GONE
        webView.visibility = View.VISIBLE
        booting = true
        webView.clearCache(true)
        webView.loadUrl(BOOT_URL)
        handler.removeCallbacks(bootTimeout)
        handler.postDelayed(bootTimeout, BOOT_TIMEOUT_MS)
    }

    private fun finishBoot() {
        if (!booting) return
        booting = false
        handler.removeCallbacks(bootTimeout)
        Log.i(TAG, "boot: loading $GAME_URL")
    }

    private inner class BootBridge {
        @JavascriptInterface
        fun done(resultJson: String) {
            Log.i(TAG, "boot: cache cleanup done $resultJson")
            handler.post { finishBoot() }
        }
    }

    /** window.close() из игры («Выйти?» → да) закрывает приложение. */
    private inner class AppBridge {
        @JavascriptInterface
        fun close() {
            Log.i(TAG, "game requested exit")
            handler.post { finish() }
        }

        /** Экспорт сохранения: WebView не скачивает blob-ссылки, поэтому игра отдаёт файл сюда в base64. */
        @JavascriptInterface
        fun saveFile(fileName: String, base64: String) {
            val bytes = try {
                Base64.decode(base64, Base64.DEFAULT)
            } catch (e: IllegalArgumentException) {
                Log.e(TAG, "saveFile: bad base64", e)
                handler.post { toast(R.string.save_failed) }
                return
            }
            Log.i(TAG, "saveFile: $fileName, ${bytes.size} bytes")
            handler.post { requestSaveLocation(fileName, bytes) }
        }
    }

    // --- Файлы: импорт и экспорт сохранений ----------------------------------------------------

    private fun showFileChooser(callback: ValueCallback<Array<Uri>>, params: WebChromeClient.FileChooserParams): Boolean {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = callback
        // Без фильтра по acceptTypes: у .sav нет MIME-типа, и с фильтром такие файлы не видны.
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
        if (params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        }
        return try {
            startActivityForResult(intent, REQUEST_PICK_FILE)
            Log.i(TAG, "file chooser opened")
            true
        } catch (e: ActivityNotFoundException) {
            Log.e(TAG, "no file picker", e)
            filePathCallback = null
            false // WebView сам отменит выбор
        }
    }

    private fun requestSaveLocation(fileName: String, bytes: ByteArray) {
        pendingSave = bytes
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/octet-stream")
            .putExtra(Intent.EXTRA_TITLE, fileName)
        if (Build.VERSION.SDK_INT >= 26) {
            // Предложить «Загрузки»; провайдер может проигнорировать подсказку.
            intent.putExtra(
                DocumentsContract.EXTRA_INITIAL_URI,
                Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADownload"),
            )
        }
        try {
            startActivityForResult(intent, REQUEST_SAVE_FILE)
        } catch (e: ActivityNotFoundException) {
            Log.e(TAG, "no document creator", e)
            pendingSave = null
            toast(R.string.save_failed)
        }
    }

    @Deprecated("Activity Result API есть только в androidx; клиент обходится без зависимостей")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        when (requestCode) {
            REQUEST_PICK_FILE -> {
                val uris: Array<Uri>? = if (resultCode == RESULT_OK && data != null) {
                    val clip = data.clipData
                    when {
                        clip != null -> Array(clip.itemCount) { clip.getItemAt(it).uri }
                        data.data != null -> arrayOf(data.data!!)
                        else -> null
                    }
                } else null
                Log.i(TAG, "file chooser result: ${uris?.size ?: "cancel"}")
                filePathCallback?.onReceiveValue(uris)
                filePathCallback = null
            }
            REQUEST_SAVE_FILE -> {
                val bytes = pendingSave
                pendingSave = null
                val uri = data?.data
                if (resultCode != RESULT_OK || uri == null || bytes == null) {
                    Log.i(TAG, "saveFile: cancelled")
                    return
                }
                Thread {
                    val ok = try {
                        contentResolver.openOutputStream(uri, "w")!!.use { it.write(bytes) }
                        true
                    } catch (e: Exception) {
                        Log.e(TAG, "saveFile: write failed for $uri", e)
                        false
                    }
                    Log.i(TAG, "saveFile: ${if (ok) "written" else "failed"} $uri")
                    handler.post { toast(if (ok) R.string.save_done else R.string.save_failed) }
                }.start()
            }
            else -> @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
        }
    }

    private fun toast(text: Int) = Toast.makeText(this, text, Toast.LENGTH_SHORT).show()

    // --- WebViewClient -------------------------------------------------------------------------

    private inner class GameWebViewClient : WebViewClient() {

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            if (request.url.toString() != BOOT_URL) return null
            return WebResourceResponse(
                "text/html", "utf-8", 200, "OK",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream(BOOT_HTML.toByteArray(Charsets.UTF_8)),
            )
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            val isGame = (uri.scheme == "https" || uri.scheme == "http") && uri.host == GAME_HOST
            if (isGame) return false
            openExternally(uri)
            return true
        }

        override fun onPageFinished(view: WebView, url: String?) {
            Log.i(TAG, "page finished: $url")
            if (mainFrameFailed) {
                showError()
            } else if (url != null && url.startsWith(GAME_ORIGIN) && url != BOOT_URL) {
                // В WebView window.close() главного окна ничего не делает — пробрасываем в Activity.
                view.evaluateJavascript(CLOSE_HOOK_JS, null)
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            Log.w(TAG, "main frame error ${error.errorCode} ${error.description} for ${request.url}")
            mainFrameFailed = true
            showError()
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            Log.e(TAG, "renderer gone (crash=${detail.didCrash()}), restarting activity")
            recreateWithoutState()
            return true
        }
    }

    private fun recreateWithoutState() {
        val intent = Intent(this, MainActivity::class.java)
        finish()
        startActivity(intent)
    }

    private fun openExternally(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            Log.w(TAG, "no activity for $uri")
        }
    }

    // --- Экран ошибки --------------------------------------------------------------------------

    private fun showError() {
        webView.stopLoading()
        webView.visibility = View.INVISIBLE
        errorView.visibility = View.VISIBLE
        errorView.findViewWithTag<View>("retry")?.requestFocus()
    }

    private fun buildErrorView(): View {
        val dp = { v: Int -> TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt() }
        val title = TextView(this).apply {
            setText(R.string.offline_title)
            setTextColor(Color.rgb(0xf2, 0xd9, 0xa0))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
            gravity = Gravity.CENTER
        }
        val text = TextView(this).apply {
            setText(R.string.offline_text)
            setTextColor(Color.rgb(0xc8, 0xb8, 0x98))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(24))
        }
        val retry = Button(this).apply {
            setText(R.string.retry)
            tag = "retry"
            setOnClickListener { boot() }
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.rgb(0x1a, 0x16, 0x12))
            setPadding(dp(32), dp(32), dp(32), dp(32))
            isClickable = true
            addView(title)
            addView(text)
            addView(retry, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        }
    }

    // --- «Назад» ------------------------------------------------------------------------------

    /**
     * «Назад» отдаётся игре. Игра держит в истории свою «запасную» запись (history.state.dustBelt),
     * но кладёт её через pushState без жеста пользователя, и Chromium помечает такую запись как
     * пропускаемую: webView.canGoBack() для неё false, а goBack() её перескакивает. Поэтому, если
     * сверху лежит запись игры, вызываем history.back() из JS — на него эта интервенция не действует,
     * и игра получает popstate. Иначе — обычная история WebView, а без неё — системное поведение.
     */
    private fun handleBack() {
        if (errorView.visibility == View.VISIBLE || booting) {
            systemBack()
            return
        }
        webView.evaluateJavascript(BACK_JS) { result ->
            when {
                result == "true" -> Log.d(TAG, "back: passed to game (popstate)")
                webView.canGoBack() -> { Log.d(TAG, "back: webView.goBack()"); webView.goBack() }
                else -> { Log.d(TAG, "back: no history, system back"); systemBack() }
            }
        }
    }

    /** Стандартное поведение «Назад» для корневой Activity. */
    private fun systemBack() {
        if (Build.VERSION.SDK_INT >= 31 && isTaskRoot) moveTaskToBack(true) else finish()
    }

    @Deprecated("Используется только до API 33")
    override fun onBackPressed() {
        handleBack()
    }

    // --- Полноэкранный режим -------------------------------------------------------------------

    private fun setupCutout() {
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = if (Build.VERSION.SDK_INT >= 30) {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                } else {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                }
            }
        }
    }

    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            if (Build.VERSION.SDK_INT < 35) {
                @Suppress("DEPRECATION")
                window.setDecorFitsSystemWindows(false) // на 35+ edge-to-edge и так включён
            }
            window.insetsController?.let {
                it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    // --- Жизненный цикл ------------------------------------------------------------------------

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.resumeTimers()
        hideSystemBars()
    }

    override fun onPause() {
        webView.onPause()
        webView.pauseTimers()
        super.onPause()
    }

    override fun onDestroy() {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        handler.removeCallbacksAndMessages(null)
        (webView.parent as? FrameLayout)?.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }
}
