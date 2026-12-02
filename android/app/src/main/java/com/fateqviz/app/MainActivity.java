package com.fateqviz.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    static final String UI_PREFS_NAME = "fateqviz_ui";
    static final String UI_PREF_THEME = "theme";
    static final String THEME_LIGHT = "light";
    static final String THEME_DARK = "dark";
    static final int LIGHT_BG_COLOR = 0xFFD8C29A;
    static final int DARK_BG_COLOR = 0xFF17120E;
    private static final int LIGHT_NAV_SCRIM = 0x802B1F17;

    static void applySystemTheme(Activity activity, WebView webView, boolean isDark) {
        if (activity == null) {
            return;
        }
        int bgColor = isDark ? DARK_BG_COLOR : LIGHT_BG_COLOR;
        Window window = activity.getWindow();
        if (window != null) {
            View decorView = window.getDecorView();
            if (decorView != null) {
                decorView.setBackgroundColor(bgColor);
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(!isDark);
                    controller.setAppearanceLightNavigationBars(!isDark);
                }
            }
        }
        if (webView != null) {
            webView.setBackgroundColor(bgColor);
        }
    }

    private boolean resolveInitialIsDark() {
        SharedPreferences prefs = getSharedPreferences(UI_PREFS_NAME, MODE_PRIVATE);
        String saved = prefs.getString(UI_PREF_THEME, null);
        if (THEME_DARK.equals(saved)) {
            return true;
        }
        if (THEME_LIGHT.equals(saved)) {
            return false;
        }
        int nightMask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightMask == Configuration.UI_MODE_NIGHT_YES;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(FateqvizPlugin.class);
        super.onCreate(savedInstanceState);

        boolean isDark = resolveInitialIsDark();
        SystemBarStyle statusBarStyle = isDark
            ? SystemBarStyle.dark(Color.TRANSPARENT)
            : SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT);
        SystemBarStyle navBarStyle = isDark
            ? SystemBarStyle.dark(Color.TRANSPARENT)
            : SystemBarStyle.light(Color.TRANSPARENT, LIGHT_NAV_SCRIM);
        EdgeToEdge.enable(this, statusBarStyle, navBarStyle);

        Bridge currentBridge = getBridge();
        applySystemTheme(this, currentBridge != null ? currentBridge.getWebView() : null, isDark);

        if (currentBridge != null) {
            currentBridge.setWebViewClient(
                new BridgeWebViewClient(currentBridge) {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                        if (request != null && "GET".equalsIgnoreCase(request.getMethod())) {
                            Uri uri = request.getUrl();
                            String host = uri != null ? uri.getHost() : null;
                            String expectedHost = currentBridge.getHost();
                            String path = uri != null ? uri.getEncodedPath() : null;
                            if (
                                host != null
                                    && expectedHost != null
                                    && host.equalsIgnoreCase(expectedHost)
                                    && path != null
                                    && path.startsWith(FateqvizMedia.ANDROID_MEDIA_PREFIX)
                            ) {
                                return FateqvizMedia.serveMediaRequest(getApplicationContext(), uri);
                            }
                        }
                        return super.shouldInterceptRequest(view, request);
                    }
                }
            );
        }
    }
}
