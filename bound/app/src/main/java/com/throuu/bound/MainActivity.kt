package com.throuu.bound

import android.annotation.SuppressLint
import android.graphics.Color
import android.graphics.Rect
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat

// 웹 공튀기기(assets/game/bound)를 앱 안에 넣어 WebView로 띄운다.
// assets는 https://appassets.androidplatform.net/ 아래에서 그대로 보이므로
// app.js의 '/game/bound/engine.js' 같은 절대 경로 import가 바뀌지 않고 동작한다.
class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        // 라이선스 화면이 열려 있을 때만(방문 기록이 있을 때만) 뒤로 가기를 가로채 화면을 닫는다
        val back = object : OnBackPressedCallback(false) {
            override fun handleOnBackPressed() = webView.goBack()
        }
        onBackPressedDispatcher.addCallback(this, back)

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#070812"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true   // 이어하기 스테이지·최고 기록(localStorage)
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.setSupportZoom(false)
            // 롱프레스 글자 선택·메뉴가 뜨지 않게
            setOnLongClickListener { true }
            isLongClickable = false
            isHapticFeedbackEnabled = false
            webViewClient = object : WebViewClientCompat() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    assetLoader.shouldInterceptRequest(request.url)

                override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                    back.isEnabled = view.canGoBack()
                }
            }
        }
        // 전체화면. 카메라 구멍 여백은 index.html이 env(safe-area-inset-*)로 처리한다
        setContentView(webView)
        hideSystemBars()

        // 화면 양 끝을 눌러도 뒤로 가기 제스처로 먹히지 않게 (전체화면에서는 전 영역을 제외할 수 있다)
        webView.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
            ViewCompat.setSystemGestureExclusionRects(v, listOf(Rect(0, 0, v.width, v.height)))
        }

        webView.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    private fun hideSystemBars() {
        WindowCompat.getInsetsController(window, webView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onPause() {
        // 웹에서 탭을 벗어날 때와 같이 blur로 일시정지시키고 눌린 키를 푼다
        webView.evaluateJavascript("window.dispatchEvent(new Event('blur'))", null)
        webView.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
