package com.fateqviz.app;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(FateqvizPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        Bridge currentBridge = getBridge();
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
