package com.potdarorganics.expenses;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The app is one screen: a WebView that shows assets/index.html.
 * The page talks to the Google Sheet through the "Android" bridge below,
 * so internet calls are made natively (no browser CORS limits).
 */
public class MainActivity extends Activity {

    private WebView web;
    private final ExecutorService pool = Executors.newFixedThreadPool(2);
    private final Handler main = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#2e6b2e"));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // keeps data offline (localStorage)
        s.setAllowFileAccess(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());   // needed for confirm() dialogs
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onAndroidBack && window.onAndroidBack()", value -> {
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        pool.shutdownNow();
        super.onDestroy();
    }

    /** Methods the web page can call as Android.request(url, callbackId). */
    private class Bridge {
        @JavascriptInterface
        public void request(final String url, final String callbackId) {
            pool.execute(() -> {
                boolean ok;
                String body;
                try {
                    body = get(url, 5);
                    ok = true;
                } catch (Exception e) {
                    ok = false;
                    body = e.getMessage() == null ? e.toString() : e.getMessage();
                }
                final String js = "window.__bridgeCb(" + JSONObject.quote(callbackId) + ","
                        + ok + "," + JSONObject.quote(body) + ")";
                main.post(() -> web.evaluateJavascript(js, null));
            });
        }
    }

    /** HTTP GET that follows redirects (Google Apps Script always redirects once). */
    private static String get(String url, int redirectsLeft) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestMethod("GET");
        int code = c.getResponseCode();
        if (code >= 300 && code < 400 && redirectsLeft > 0) {
            String next = c.getHeaderField("Location");
            c.disconnect();
            return get(new URL(new URL(url), next).toString(), redirectsLeft - 1);
        }
        InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (in != null) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
        }
        c.disconnect();
        String text = out.toString("UTF-8");
        if (code >= 400) throw new Exception("HTTP " + code);
        return text;
    }
}
