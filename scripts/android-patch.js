/* يضيف صلاحيات أندرويد اللازمة (موقع/إشعارات/منبهات دقيقة) ويبدّل أيقونة التطبيق بعد cap add android */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), app = path.join(root, 'android', 'app', 'src', 'main');
const mf = path.join(app, 'AndroidManifest.xml');
if (!fs.existsSync(mf)) { console.error('مجلد android غير موجود. نفّذ: npm run android:init'); process.exit(1); }
let x = fs.readFileSync(mf, 'utf8');
const perms = ['INTERNET', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS', 'CAMERA', 'SCHEDULE_EXACT_ALARM', 'USE_EXACT_ALARM', 'RECEIVE_BOOT_COMPLETED', 'VIBRATE', 'WAKE_LOCK', 'BLUETOOTH_CONNECT', 'BLUETOOTH_SCAN', 'BLUETOOTH', 'BLUETOOTH_ADMIN'];
for (const p of perms) if (!x.includes('android.permission.' + p + '"')) x = x.replace('</manifest>', '    <uses-permission android:name="android.permission.' + p + '" />\n</manifest>');
if (!x.includes('android.hardware.camera')) x = x.replace('</manifest>', '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>');
if (!x.includes('enableOnBackInvokedCallback')) x = x.replace('<application', '<application android:enableOnBackInvokedCallback="false"');
if (!x.includes('com.whatsapp.w4b')) x = x.replace('</manifest>', '    <queries>\n        <package android:name="com.whatsapp.w4b" />\n        <package android:name="com.whatsapp" />\n    </queries>\n</manifest>');
fs.writeFileSync(mf, x);
/* جسر واتساب بيزنس: يفتح الرسالة في WhatsApp Business أولًا ثم واتساب العادي */
const jd = path.join(app, 'java', 'com', 'ahmedyoussef', 'central');
fs.mkdirSync(jd, { recursive: true });
fs.writeFileSync(path.join(jd, 'WaBusinessPlugin.java'), `package com.ahmedyoussef.central;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WaBusiness")
public class WaBusinessPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        if (url == null) { call.reject("no url"); return; }
        String[] pkgs = new String[] { "com.whatsapp.w4b", "com.whatsapp" };
        for (String p : pkgs) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.setPackage(p);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                JSObject r = new JSObject();
                r.put("package", p);
                call.resolve(r);
                return;
            } catch (Exception e) { /* جرّب التطبيق التالي */ }
        }
        call.reject("whatsapp not installed");
    }
}
`);
fs.writeFileSync(path.join(jd, 'MainActivity.java'), `package com.ahmedyoussef.central;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WaBusinessPlugin.class);
        registerPlugin(AysPrintPlugin.class);
        registerPlugin(AysBtPrintPlugin.class);
        registerPlugin(AysExitPlugin.class);
        super.onCreate(savedInstanceState);
    }

    /* زر الرجوع: يتبعت للبرنامج يقرر. البرنامج مش بيتقفل من زر الرجوع ابدا. */
    @Override
    public void onBackPressed() {
        try {
            WebView w = getBridge().getWebView();
            if (w != null) {
                w.evaluateJavascript("(function(){try{return (window.aysHardwareBack?window.aysHardwareBack():'x')}catch(e){return 'x'}})()", null);
                return;
            }
        } catch (Throwable t) { }
        try { moveTaskToBack(true); } catch (Throwable t) { }
    }
}
`);
fs.writeFileSync(path.join(jd, 'AysExitPlugin.java'), `package com.ahmedyoussef.central;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AysExit")
public class AysExitPlugin extends Plugin {
    @PluginMethod
    public void exit(PluginCall call) {
        try { call.resolve(); } catch (Throwable t) { }
        try { getActivity().finishAndRemoveTask(); } catch (Throwable t) { }
    }
}
`);

/* طباعة أندرويد عبر خدمة الطباعة في النظام (إصدار 33) */
fs.writeFileSync(path.join(jd, 'AysPrintPlugin.java'), `package com.ahmedyoussef.central;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AysPrint")
public class AysPrintPlugin extends Plugin {
    private WebView printView;

    @PluginMethod
    public void print(final PluginCall call) {
        final String html = call.getString("html");
        final String title = call.getString("title", "print");
        if (html == null) { call.reject("no html"); return; }
        getActivity().runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    final boolean[] done = { false };
                    WebView w = new WebView(getActivity());
                    w.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            if (done[0]) return;
                            done[0] = true;
                            PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                            PrintDocumentAdapter ad = view.createPrintDocumentAdapter(title);
                            pm.print(title, ad, new PrintAttributes.Builder().build());
                            call.resolve();
                        }
                    });
                    printView = w;
                    w.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
                } catch (Exception e) {
                    call.reject(String.valueOf(e.getMessage()));
                }
            }
        });
    }
}
`);
fs.writeFileSync(path.join(jd, 'AysBtPrintPlugin.java'), `package com.ahmedyoussef.central;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.util.Set;
import java.util.UUID;

@CapacitorPlugin(name = "AysBtPrint")
public class AysBtPrintPlugin extends Plugin {
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private BluetoothAdapter adapter() { return BluetoothAdapter.getDefaultAdapter(); }

    @PluginMethod
    public void list(PluginCall call) {
        try {
            BluetoothAdapter a = adapter();
            if (a == null) { call.reject("الموبايل مش بيدعم البلوتوث"); return; }
            if (Build.VERSION.SDK_INT >= 31 && getContext().checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                call.reject("لازم تسمح للتطبيق بالوصول للأجهزة القريبة (البلوتوث) من إعدادات الموبايل");
                return;
            }
            JSArray arr = new JSArray();
            Set<BluetoothDevice> bonded = a.getBondedDevices();
            if (bonded != null) {
                for (BluetoothDevice d : bonded) {
                    JSObject o = new JSObject();
                    String nm = "طابعة";
                    try { if (d.getName() != null) nm = d.getName(); } catch (Exception e) { }
                    o.put("name", nm);
                    o.put("address", d.getAddress());
                    arr.put(o);
                }
            }
            JSObject r = new JSObject();
            r.put("devices", arr);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    @PluginMethod
    public void write(final PluginCall call) {
        final String address = call.getString("address");
        final String b64 = call.getString("b64");
        if (address == null || b64 == null) { call.reject("بيانات الطباعة ناقصة"); return; }
        new Thread(new Runnable() {
            public void run() {
                BluetoothSocket sock = null;
                try {
                    BluetoothAdapter a = adapter();
                    if (a == null) { call.reject("مفيش بلوتوث"); return; }
                    BluetoothDevice d = a.getRemoteDevice(address);
                    try { a.cancelDiscovery(); } catch (Exception e) { }
                    sock = d.createRfcommSocketToServiceRecord(SPP);
                    sock.connect();
                    byte[] data = Base64.decode(b64, Base64.DEFAULT);
                    OutputStream os = sock.getOutputStream();
                    os.write(data);
                    os.flush();
                    Thread.sleep(400);
                    try { sock.close(); } catch (Exception e) { }
                    JSObject r = new JSObject();
                    r.put("ok", true);
                    call.resolve(r);
                } catch (Exception e) {
                    try { if (sock != null) sock.close(); } catch (Exception e2) { }
                    call.reject("تعذر الإرسال للطابعة: " + e.getMessage());
                }
            }
        }).start();
    }
}
`);
const res = path.join(app, 'res'), icon = path.join(root, 'icon-192.png');
fs.rmSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true, force: true });
for (const d of fs.readdirSync(res).filter(d => d.startsWith('mipmap-')))
  for (const n of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) fs.copyFileSync(icon, path.join(res, d, n));
/* صوت الأذان داخل إشعارات الصلاة (يعمل والتطبيق مغلق): ضع ملف الأذان في native-sounds/adhan.mp3 قبل البناء */
{
  const sndDir = path.join(root, 'native-sounds'), wwwDir = path.join(root, 'www');
  const f = fs.existsSync(sndDir) ? fs.readdirSync(sndDir).find(n => /^adhan\.(mp3|ogg|wav)$/i.test(n)) : null;
  fs.mkdirSync(wwwDir, { recursive: true });
  if (f) {
    const raw = path.join(res, 'raw'); fs.mkdirSync(raw, { recursive: true });
    fs.copyFileSync(path.join(sndDir, f), path.join(raw, f.toLowerCase()));
    fs.writeFileSync(path.join(wwwDir, 'native-config.json'), JSON.stringify({ adhan: true, adhan_file: f.toLowerCase() }));
    console.log('تم تضمين صوت الأذان:', f);
  } else {
    fs.writeFileSync(path.join(wwwDir, 'native-config.json'), JSON.stringify({ adhan: false }));
    console.warn('تنبيه: لم يوجد native-sounds/adhan.mp3 — إشعارات الصلاة هتشتغل بصوت الإشعار العادي بدل الأذان.');
  }
}
console.log('تم تعديل AndroidManifest والأيقونات');

/* لون شريط الحالة بنفس لون شريط MicroPOS */
const st = path.join(app, 'res', 'values', 'styles.xml');
if (fs.existsSync(st)) {
  let sx = fs.readFileSync(st, 'utf8');
  if (!sx.includes('statusBarColor')) {
    sx = sx.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, '$1\n        <item name="android:statusBarColor">#2F3E9E</item>');
    fs.writeFileSync(st, sx);
  }
}
