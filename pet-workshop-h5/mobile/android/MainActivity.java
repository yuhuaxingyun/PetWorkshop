package com.littlepawdays.web;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.IOException;

public final class MainActivity extends Activity {
    private WebView game;

    private String entryPoint() {
        try (BufferedReader input = new BufferedReader(
                new InputStreamReader(getAssets().open("origin.txt"), "UTF-8"))) {
            String origin = input.readLine();
            return origin == null || origin.isEmpty()
                    ? "file:///android_asset/index.html" : origin + "/";
        } catch (IOException error) {
            throw new IllegalStateException("Missing app configuration", error);
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String entry = entryPoint();
        game = new WebView(this);
        game.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebChromeClient(new WebChromeClient());
        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String target = request.getUrl().toString();
                return !target.equals(entry) && !target.startsWith(entry + "#");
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
