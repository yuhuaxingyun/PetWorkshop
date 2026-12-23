package com.littlepawdays.web;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public final class MainActivity extends Activity {
    private static final String FALLBACK_URL = "file:///android_asset/index.html";
    private WebView game;
    private String entry;
    private boolean usingFallback = false;

    private String entryPoint() {
        try (BufferedReader input = new BufferedReader(
                new InputStreamReader(getAssets().open("origin.txt"), "UTF-8"))) {
            String origin = input.readLine();
            if (origin != null) {
                origin = origin.trim();
            }
            return origin == null || origin.isEmpty() ? FALLBACK_URL : origin + "/";
        } catch (IOException error) {
            return FALLBACK_URL;
        }
    }

    private void loadFallback() {
        if (usingFallback) return;
        usingFallback = true;
        entry = FALLBACK_URL;
        game.loadUrl(FALLBACK_URL);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.parseColor("#EFFBFF"));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            View decor = getWindow().getDecorView();
            decor.setSystemUiVisibility(
                    decor.getSystemUiVisibility() | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        }

        entry = entryPoint();
        usingFallback = FALLBACK_URL.equals(entry);
        game = new WebView(this);
        game.setBackgroundColor(Color.parseColor("#F5F3E8"));
        game.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(
                    insets.getSystemWindowInsetLeft(),
                    insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(),
                    insets.getSystemWindowInsetBottom());
            return insets;
        });

        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        game.setWebChromeClient(new WebChromeClient());
        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String target = request.getUrl().toString();
                return !target.equals(entry) && !target.startsWith(entry + "#");
            }

            @Override
            public void onReceivedError(
                    WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame() && !usingFallback) {
                    loadFallback();
                }
            }
        });
        setContentView(game);
        game.loadUrl(entry);
    }

    @Override
    protected void onPause() {
        game.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        game.onResume();
    }

    @Override
    protected void onDestroy() {
        game.destroy();
        super.onDestroy();
    }
}
