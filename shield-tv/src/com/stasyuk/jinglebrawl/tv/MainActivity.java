package com.stasyuk.jinglebrawl.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.IOException;

public class MainActivity extends Activity {
    private static final String ONLINE_HOST = "xmas-family-brawl.ystasyuk.workers.dev";
    private static final String ONLINE_BASE = "https://" + ONLINE_HOST;

    private LocalAssetServer server;
    private WebView webView;
    private String localBaseUrl;
    private long lastHostBackPressMs = 0L;
    private long lastExitBackPressMs = 0L;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        server = new LocalAssetServer(getAssets());
        try {
            int port = server.start();
            localBaseUrl = "http://127.0.0.1:" + port;
        } catch (IOException e) {
            Toast.makeText(this, "Could not start local game server", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#14102e"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.setKeepScreenOn(true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new ShieldBridge(), "ShieldBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if ("127.0.0.1".equals(host) || ONLINE_HOST.equals(host)) {
                    return false;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                lastHostBackPressMs = 0L;
                lastExitBackPressMs = 0L;
                view.requestFocus();
                applyImmersiveMode();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    Uri uri = request.getUrl();
                    if (uri != null && ONLINE_HOST.equals(uri.getHost())) {
                        view.loadUrl(localBaseUrl + "/#offline");
                    }
                }
            }
        });

        setContentView(webView);
        applyImmersiveMode();
        webView.loadUrl(localBaseUrl + "/");
        webView.requestFocus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.requestFocus();
        }
        applyImmersiveMode();
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        if (server != null) {
            server.stop();
            server = null;
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
            if (webView != null) webView.requestFocus();
        }
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController ctrl = getWindow().getInsetsController();
            if (ctrl != null) {
                ctrl.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                ctrl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    private boolean isNetworkAvailable() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        Network active = cm.getActiveNetwork();
        if (active == null) return false;
        NetworkCapabilities caps = cm.getNetworkCapabilities(active);
        if (caps == null) return false;
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    // ---- Shield controller bridge (8BitDo SN30 Pro in X-Input = Xbox One S BT 045e:02e0) ----
    // Chromium's Android Gamepad API applies its "Xbox One S 2016 firmware" table to 045e:02e0, which
    // mislabels the shoulders (LB -> Select, RB -> Start) and drops the digital triggers (THUMBL/THUMBR).
    // Catch shoulders, triggers and Start here, before the WebView, and tell the page directly.
    private final Map<Integer, Boolean> triggerAxisDown = new HashMap<>();

    private static boolean isGamepadSource(int source) {
        return (source & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                || (source & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;
    }

    /** "special", "pause" or null (leave to the WebView / Gamepad API). */
    static String shieldPadAction(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_BUTTON_L1:
            case KeyEvent.KEYCODE_BUTTON_R1:
            case KeyEvent.KEYCODE_BUTTON_L2:
            case KeyEvent.KEYCODE_BUTTON_R2:
            case KeyEvent.KEYCODE_BUTTON_THUMBL:
            case KeyEvent.KEYCODE_BUTTON_THUMBR:
                return "special";
            case KeyEvent.KEYCODE_BUTTON_START:
            case KeyEvent.KEYCODE_MENU:
                return "pause";
            default:
                return null;
        }
    }

    private static boolean isGameController(InputDevice d) {
        if (d == null || d.isVirtual()) return false;
        int s = d.getSources();
        return (s & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                || (s & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;
    }

    /** Connected game controllers ordered by Android controller number (ties: device id). */
    private static List<InputDevice> orderedControllers() {
        List<InputDevice> out = new ArrayList<>();
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (isGameController(d)) out.add(d);
        }
        out.sort((a, b) -> {
            int c = Integer.compare(a.getControllerNumber(), b.getControllerNumber());
            return c != 0 ? c : Integer.compare(a.getId(), b.getId());
        });
        return out;
    }

    private void sendPadEvent(String type, int deviceId, boolean down) {
        if (webView == null) return;
        List<InputDevice> pads = orderedControllers();
        StringBuilder order = new StringBuilder("[");
        StringBuilder nums = new StringBuilder("[");
        int rank = -1, ctrl = 0;
        for (int i = 0; i < pads.size(); i++) {
            InputDevice d = pads.get(i);
            if (i > 0) { order.append(','); nums.append(','); }
            order.append(d.getId());
            nums.append(d.getControllerNumber());
            if (d.getId() == deviceId) { rank = i; ctrl = d.getControllerNumber(); }
        }
        order.append(']'); nums.append(']');
        InputDevice dev = InputDevice.getDevice(deviceId);
        int vendor = dev != null ? dev.getVendorId() : 0, product = dev != null ? dev.getProductId() : 0;
        String js = "window.__jbPadEvent && window.__jbPadEvent({type:'" + type + "',device:" + deviceId
                + ",down:" + down + ",rank:" + rank + ",controller:" + ctrl + ",order:" + order + ",controllers:" + nums
                + ",vendor:" + vendor + ",product:" + product + "});";
        webView.evaluateJavascript(js, null);
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent event) {
        // Analog triggers (pads that report L2/R2 as axes). Never consume motion events: the same
        // event carries the sticks and the d-pad hat.
        if (event.getAction() == MotionEvent.ACTION_MOVE && isGamepadSource(event.getSource())) {
            int dev = event.getDeviceId();
            float lt = Math.max(event.getAxisValue(MotionEvent.AXIS_LTRIGGER), event.getAxisValue(MotionEvent.AXIS_BRAKE));
            float rt = Math.max(event.getAxisValue(MotionEvent.AXIS_RTRIGGER), event.getAxisValue(MotionEvent.AXIS_GAS));
            boolean[] now = { lt > 0.5f, rt > 0.5f };
            for (int t = 0; t < 2; t++) {
                int key = dev * 2 + t;
                boolean was = Boolean.TRUE.equals(triggerAxisDown.get(key));
                if (now[t] != was) {
                    triggerAxisDown.put(key, now[t]);
                    sendPadEvent("special", dev, now[t]);
                }
            }
        }
        return super.dispatchGenericMotionEvent(event);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();
        int source = event.getSource();
        boolean fromGamepad = (source & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                || (source & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;

        String padAction = shieldPadAction(keyCode);
        if (padAction != null && (fromGamepad || keyCode == KeyEvent.KEYCODE_BUTTON_START
                || (keyCode == KeyEvent.KEYCODE_MENU && isGameController(event.getDevice())))) {
            int act = event.getAction();
            if (act == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) sendPadEvent(padAction, event.getDeviceId(), true);
            else if (act == KeyEvent.ACTION_UP) sendPadEvent(padAction, event.getDeviceId(), false);
            return true;
        }

        // Let Bluetooth controllers reach Chromium's W3C Gamepad API cleanly without
        // BUTTON_B accidentally triggering Android TV Back/exit mid-match.
        if (fromGamepad && keyCode == KeyEvent.KEYCODE_BUTTON_B) {
            super.dispatchKeyEvent(event);
            return true;
        }

        if (keyCode == KeyEvent.KEYCODE_BACK) {
            // TV remote Back (LG remote over HDMI-CEC arrives as KEYCODE_BACK from a keyboard / d-pad /
            // HDMI source). Controller B is KEYCODE_BUTTON_B and is handled above; a KEYCODE_BACK that
            // comes from a gamepad keeps the old Escape behaviour and never runs the remote-Back steps.
            if (fromGamepad || isGameController(event.getDevice())) {
                if (event.getAction() == KeyEvent.ACTION_UP) handleTvBack();
                return true;
            }
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) handleRemoteBack();
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // Back that bypasses dispatchKeyEvent (predictive-back / accessibility paths).
        handleRemoteBack();
    }

    /** Ask the page to take one remote-Back step; leave the app only when the page says it is on the title/main menu. */
    private void handleRemoteBack() {
        if (webView == null) return;
        String url = webView.getUrl();
        if (url == null) url = "";
        if (url.contains(ONLINE_HOST)) { handleTvBack(); return; }
        lastHostBackPressMs = 0L;
        lastExitBackPressMs = 0L;
        webView.evaluateJavascript(
                "(function(){try{return window.__jbRemoteBack?String(window.__jbRemoteBack()):'none';}catch(e){return 'none';}})()",
                value -> {
                    String v = value == null ? "" : value.replace("\"", "");
                    if ("exit".equals(v)) finish();
                    else if (!"handled".equals(v)) handleTvBack();   // page without the Back hook: old behaviour
                });
    }

    private void handleTvBack() {
        if (webView == null) return;
        String url = webView.getUrl();
        if (url == null) url = "";

        // If on live online Cloudflare Worker (Family Battle / Phone Join), return cleanly to local offline app
        if (url.contains(ONLINE_HOST)) {
            lastExitBackPressMs = 0L;
            if (url.contains("/host/")) {
                long now = SystemClock.elapsedRealtime();
                if (lastHostBackPressMs > 0L && now - lastHostBackPressMs < 2000L) {
                    lastHostBackPressMs = 0L;
                    webView.loadUrl(ONLINE_BASE + "/#family");
                } else {
                    lastHostBackPressMs = now;
                    Toast.makeText(MainActivity.this, "Press Back again to leave host lobby", Toast.LENGTH_SHORT).show();
                }
            } else if (url.contains("/join/")) {
                lastHostBackPressMs = 0L;
                webView.loadUrl(ONLINE_BASE + "/#family");
            } else {
                lastHostBackPressMs = 0L;
                webView.loadUrl(localBaseUrl + "/#menu");
            }
            return;
        }

        lastHostBackPressMs = 0L;

        // On local Arcade / Solo / Demo, send Escape to pause or step back cleanly
        if (url.contains("/solo") || url.contains("/demo") || url.contains("/tournament")) {
            lastExitBackPressMs = 0L;
            webView.evaluateJavascript(
                    "window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));",
                    null);
            return;
        }

        // On local Home: if attract demo or a sub-panel is active, send Escape; if on title/menu, double-press Back to exit
        webView.evaluateJavascript(
                "(function(){if(document.querySelector('.ts-stage.is-attract'))return 'attract';var t=document.querySelector('.ts');return t?t.dataset.view:'';})()",
                value -> {
                    String view = value == null ? "" : value.replace("\"", "");
                    if (!view.isEmpty() && !"title".equals(view) && !"menu".equals(view)) {
                        lastExitBackPressMs = 0L;
                        webView.evaluateJavascript(
                                "window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));",
                                null);
                    } else {
                        long now = SystemClock.elapsedRealtime();
                        if (lastExitBackPressMs > 0L && now - lastExitBackPressMs < 2000L) {
                            lastExitBackPressMs = 0L;
                            finish();
                        } else {
                            lastExitBackPressMs = now;
                            Toast.makeText(MainActivity.this, "Press Back again to exit Jingle Brawl", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
    }

    public final class ShieldBridge {
        @JavascriptInterface
        public boolean isOnline() {
            return isNetworkAvailable();
        }

        @JavascriptInterface
        public void openOnline(final String hash) {
            final String safe = (hash != null && hash.startsWith("#")) ? hash : "#family";
            runOnUiThread(() -> {
                if (webView == null) return;
                if (isNetworkAvailable()) {
                    webView.loadUrl(ONLINE_BASE + "/" + safe);
                } else {
                    webView.loadUrl(localBaseUrl + "/#offline");
                }
            });
        }

        @JavascriptInterface
        public void openOfflineHome() {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.loadUrl(localBaseUrl + "/#menu");
                }
            });
        }

        @JavascriptInterface
        public String getAppVersion() {
            return "1.0.0";
        }
    }
}
