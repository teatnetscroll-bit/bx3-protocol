package space.bx3.cassa;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.OutputStream;
import java.util.UUID;

/**
 * BEEXTREE Cassa: apre la cassa di bx3.space (stessa infrastruttura del sito: Vercel + porta RPC del sito)
 * e aggiunge solo ciò che una pagina web non può fare: stampare sulla stampante interna del SUNMI V2s
 * e tenere lo schermo acceso mentre si aspetta il pagamento.
 */
public class MainActivity extends Activity {

    private static final String HOME = "https://bx3.space/pos/";
    // Sui SUNMI la stampante interna è un dispositivo Bluetooth già abbinato, sempre con questo indirizzo.
    private static final String INNER_PRINTER = "00:11:22:33:44:55";
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);

        web.addJavascriptInterface(new Bridge(), "BX3Native");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                // Dentro l'app si apre SOLO bx3.space: tutto il resto va fuori (browser, wallet...).
                if ("https".equals(u.getScheme()) && isOurHost(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });

        if (Build.VERSION.SDK_INT >= 31
                && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, 1);
        }

        if (state != null) web.restoreState(state); else web.loadUrl(HOME);
    }

    private static boolean isOurHost(String h) {
        return "bx3.space".equals(h) || "www.bx3.space".equals(h);
    }

    private boolean onOurPage() {
        try {
            String url = web.getUrl();
            return url != null && isOurHost(Uri.parse(url).getHost());
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    /** Funzioni che la pagina della cassa può chiamare (window.BX3Native). */
    private class Bridge {

        @JavascriptInterface
        public String printEscPos(String base64) {
            if (!onOurPageSync()) return "pagina non autorizzata";
            byte[] data;
            try {
                data = Base64.decode(base64, Base64.DEFAULT);
            } catch (Exception e) {
                return "dati non validi";
            }
            if (data.length == 0 || data.length > 16384) return "dati non validi";

            BluetoothAdapter bt = BluetoothAdapter.getDefaultAdapter();
            if (bt == null) return "questo dispositivo non ha la stampante interna";
            if (!bt.isEnabled()) return "Bluetooth spento: accendilo nelle impostazioni";
            BluetoothSocket sock = null;
            try {
                BluetoothDevice dev = bt.getRemoteDevice(INNER_PRINTER);
                sock = dev.createInsecureRfcommSocketToServiceRecord(SPP);
                sock.connect();
                OutputStream os = sock.getOutputStream();
                os.write(data);
                os.flush();
                Thread.sleep(300); // lascia alla stampante il tempo di ricevere tutto
                return "ok";
            } catch (SecurityException e) {
                return "permesso Bluetooth negato";
            } catch (Exception e) {
                return "stampante non raggiungibile (" + e.getClass().getSimpleName() + ")";
            } finally {
                try { if (sock != null) sock.close(); } catch (Exception ignored) { }
            }
        }

        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        // La WebView si legge solo dal suo thread: si chiede l'indirizzo attuale e si aspetta la risposta.
        private boolean onOurPageSync() {
            final boolean[] ok = {false};
            final Object lock = new Object();
            final boolean[] done = {false};
            runOnUiThread(() -> {
                synchronized (lock) { ok[0] = onOurPage(); done[0] = true; lock.notifyAll(); }
            });
            synchronized (lock) {
                long end = System.currentTimeMillis() + 2000;
                while (!done[0] && System.currentTimeMillis() < end) {
                    try { lock.wait(200); } catch (InterruptedException e) { break; }
                }
            }
            return ok[0];
        }
    }
}
