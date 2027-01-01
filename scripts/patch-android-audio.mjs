import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

// 1. Patch AndroidManifest.xml: mic permissions + Android 11+ TTS_SERVICE <queries>
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
  '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
  '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
];

for (const perm of permissions) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace('</manifest>', `    ${perm}\n</manifest>`);
  }
}

const ttsQueryBlock = `    <queries>
        <package android:name="com.google.android.tts" />
        <intent>
            <action android:name="android.intent.action.TTS_SERVICE" />
        </intent>
    </queries>`;

if (!manifest.includes('android.intent.action.TTS_SERVICE')) {
  manifest = manifest.replace('</manifest>', `${ttsQueryBlock}\n</manifest>`);
} else if (!manifest.includes('com.google.android.tts')) {
  manifest = manifest.replace(
    '<queries>',
    '<queries>\n        <package android:name="com.google.android.tts" />'
  );
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// 2. Patch MainActivity.java:
//    - Hardware WebGL acceleration for smooth 60 FPS gameplay on phones
//    - Automatic audio playback + STREAM_MUSIC hardware volume control
//    - Runtime RECORD_AUDIO permission + WebView mic grant for Talking Buddy
//    - Native Android TextToSpeech JS bridge (window.AndroidTTS) for guaranteed Bengali voice inside APK!
const mainActivityDir = path.resolve('android/app/src/main/java/com/babu/winterrun');
const mainActivityPath = path.join(mainActivityDir, 'MainActivity.java');

const javaSrc = `package com.babu.winterrun;

import android.Manifest;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.Locale;

public class MainActivity extends BridgeActivity implements TextToSpeech.OnInitListener {
    private static final String TAG = "BaburTTS";
    private static final String GOOGLE_TTS_PKG = "com.google.android.tts";
    private static final int REQ_RECORD_AUDIO = 4001;
    private volatile TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private volatile boolean bengaliAvailable = false;
    private boolean triedFallbackEngine = false;
    private String activeEnginePkg = GOOGLE_TTS_PKG;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        // Initialize native Android TextToSpeech (prefer Google Speech Services for crisp bn-BD / bn-IN)
        initTtsEngine(true);

        // Request Android runtime microphone permission for Talking Buddy
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.RECORD_AUDIO},
                    REQ_RECORD_AUDIO
            );
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setLayerType(WebView.LAYER_TYPE_HARDWARE, null);
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);

            // Expose native Bengali TTS to JS: window.AndroidTTS.speak(text, id, pitch, rate)
            webView.addJavascriptInterface(new AndroidTtsBridge(), "AndroidTTS");

            webView.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        boolean wantsAudio = false;
                        for (String r : request.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                                wantsAudio = true;
                                break;
                            }
                        }
                        if (wantsAudio) {
                            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                                    == PackageManager.PERMISSION_GRANTED) {
                                request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                            } else {
                                ActivityCompat.requestPermissions(
                                        MainActivity.this,
                                        new String[]{Manifest.permission.RECORD_AUDIO},
                                        REQ_RECORD_AUDIO
                                );
                                request.deny();
                            }
                        } else {
                            super.onPermissionRequest(request);
                        }
                    });
                }
            });
        }
    }

    private void initTtsEngine(boolean preferGoogle) {
        try {
            if (tts != null) {
                try {
                    tts.stop();
                    tts.shutdown();
                } catch (Exception ignored) {}
                tts = null;
            }
            ttsReady = false;
            bengaliAvailable = false;
            if (preferGoogle && isPackageInstalled(GOOGLE_TTS_PKG)) {
                activeEnginePkg = GOOGLE_TTS_PKG;
                tts = new TextToSpeech(getApplicationContext(), this, GOOGLE_TTS_PKG);
            } else {
                triedFallbackEngine = true;
                activeEnginePkg = "default";
                tts = new TextToSpeech(getApplicationContext(), this);
            }
        } catch (Exception e) {
            Log.w(TAG, "TTS init error: " + e.getMessage());
            if (!triedFallbackEngine) {
                triedFallbackEngine = true;
                try {
                    activeEnginePkg = "default";
                    tts = new TextToSpeech(getApplicationContext(), this);
                } catch (Exception ignored) {
                    ttsReady = false;
                }
            }
        }
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @Override
    public void onInit(int status) {
        final TextToSpeech engine = tts;
        if (status != TextToSpeech.SUCCESS || engine == null) {
            Log.w(TAG, "TTS onInit failed (" + activeEnginePkg + "), status=" + status);
            if (!triedFallbackEngine) {
                initTtsEngine(false);
            } else {
                ttsReady = false;
            }
            return;
        }
        try {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
            engine.setAudioAttributes(attrs);

            int res = engine.setLanguage(new Locale("bn", "BD"));
            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                res = engine.setLanguage(new Locale("bn", "IN"));
            }
            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                res = engine.setLanguage(new Locale("bn"));
            }
            if (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED) {
                bengaliAvailable = true;
            } else {
                bengaliAvailable = false;
                if (!triedFallbackEngine) {
                    Log.i(TAG, "Bengali missing in " + activeEnginePkg + ", trying default engine");
                    initTtsEngine(false);
                    return;
                }
                engine.setLanguage(Locale.getDefault());
            }

            engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {}

                @Override
                public void onDone(String utteranceId) {
                    notifyJsDone(utteranceId);
                }

                @Override
                @SuppressWarnings("deprecation")
                public void onError(String utteranceId) {
                    notifyJsDone(utteranceId);
                }

                @Override
                public void onError(String utteranceId, int errorCode) {
                    notifyJsDone(utteranceId);
                }
            });
            ttsReady = true;
            Log.i(TAG, "TTS ready (" + activeEnginePkg + "), bn=" + bengaliAvailable);
        } catch (Exception e) {
            Log.w(TAG, "TTS config error: " + e.getMessage());
            ttsReady = false;
        }
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode,
            @NonNull String[] permissions,
            @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_RECORD_AUDIO && grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            Log.i(TAG, "RECORD_AUDIO permission granted");
        }
    }

    private void notifyJsDone(final String utteranceId) {
        if (utteranceId == null) return;
        final String safeId = utteranceId.replaceAll("[^a-zA-Z0-9_-]", "");
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(
                        "window.__onAndroidTtsDone && window.__onAndroidTtsDone('" + safeId + "')",
                        null
                );
            }
        });
    }

    private class AndroidTtsBridge {
        @JavascriptInterface
        public boolean isReady() {
            return ttsReady && tts != null;
        }

        @JavascriptInterface
        public boolean isBengaliAvailable() {
            return ttsReady && bengaliAvailable;
        }

        @JavascriptInterface
        public boolean speak(final String text, final String utteranceId, final float pitch, final float rate) {
            final TextToSpeech engine = tts;
            if (!ttsReady || engine == null || text == null || text.trim().isEmpty()) {
                return false;
            }
            try {
                engine.setPitch(Math.max(0.5f, Math.min(2.0f, pitch)));
                engine.setSpeechRate(Math.max(0.6f, Math.min(1.8f, rate)));
                Bundle params = new Bundle();
                params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
                int r = engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
                return r == TextToSpeech.SUCCESS;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void stop() {
            final TextToSpeech engine = tts;
            if (engine != null) {
                try {
                    engine.stop();
                } catch (Exception ignored) {}
            }
        }
    }

    @Override
    public void onDestroy() {
        final TextToSpeech engine = tts;
        tts = null;
        ttsReady = false;
        if (engine != null) {
            try {
                engine.stop();
                engine.shutdown();
            } catch (Exception ignored) {}
        }
        super.onDestroy();
    }
}
`;

fs.mkdirSync(mainActivityDir, { recursive: true });
fs.writeFileSync(mainActivityPath, javaSrc, 'utf8');

// 3. Copy Noha & Juha twin-baby app icons into Android launcher mipmap directories
const iconSrcRoot = path.join(repoRoot, 'public/android-icons');
const resRoot = path.resolve('android/app/src/main/res');
if (fs.existsSync(iconSrcRoot)) {
  const densities = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
  for (const d of densities) {
    const srcDir = path.join(iconSrcRoot, d);
    const dstDir = path.join(resRoot, d);
    if (!fs.existsSync(srcDir)) continue;
    fs.mkdirSync(dstDir, { recursive: true });
    for (const file of fs.readdirSync(srcDir)) {
      if (file.endsWith('.png')) {
        fs.copyFileSync(path.join(srcDir, file), path.join(dstDir, file));
      }
    }
  }

  const valuesDir = path.join(resRoot, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#2B8FEF</color>\n</resources>\n`,
    'utf8'
  );

  const anyDpiDir = path.join(resRoot, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');
  console.log('Installed Noha & Juha Android launcher icons successfully');
}

console.log('Patched AndroidManifest.xml and MainActivity.java (with native Android TTS + HW WebGL) successfully');
