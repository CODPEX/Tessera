package com.codpex.tessera

import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebSettings
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import kotlin.math.roundToInt

class MainActivity : TauriActivity() {
  @Volatile private var safeTopDp = 0
  @Volatile private var safeBottomDp = 0

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // Tessera starts in its dark theme, even when the phone is in light mode.
    applyBarAppearance(true)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    // The UI is bundled with the APK, so the shell never needs a disk cache.
    // Keep upgrades deterministic and avoid carrying cached shell assets
    // between releases. Authentication lives in localStorage and is kept.
    webView.settings.cacheMode = WebSettings.LOAD_NO_CACHE
    webView.clearCache(true)
    webView.addJavascriptInterface(HostBridge(this), "TesseraHost")
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript(
          "window.dispatchEvent(new Event('tessera:hardware-back'))",
          null,
        )
      }
    })
    ViewCompat.setOnApplyWindowInsetsListener(webView) { _, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
      )
      val density = resources.displayMetrics.density
      safeTopDp = (bars.top / density).roundToInt()
      safeBottomDp = (bars.bottom / density).roundToInt()
      webView.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('tessera:insets-changed'," +
          "{detail:{top:$safeTopDp,bottom:$safeBottomDp}}))",
        null,
      )
      insets
    }
    ViewCompat.requestApplyInsets(webView)
  }

  internal fun applyBarAppearance(dark: Boolean) {
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = !dark
      isAppearanceLightNavigationBars = !dark
    }
  }

  internal fun safeTop(): Int = safeTopDp

  internal fun safeBottom(): Int = safeBottomDp
}

/** A deliberately tiny local bridge: system bars, safe areas and Back. */
class HostBridge(private val activity: MainActivity) {
  @JavascriptInterface
  fun setDarkTheme(dark: Boolean) {
    activity.runOnUiThread { activity.applyBarAppearance(dark) }
  }

  @JavascriptInterface
  fun exitApp() {
    activity.runOnUiThread { activity.finish() }
  }

  @JavascriptInterface
  fun getSafeTop(): Int = activity.safeTop()

  @JavascriptInterface
  fun getSafeBottom(): Int = activity.safeBottom()
  }
