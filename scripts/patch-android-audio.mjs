import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

// 1. Patch AndroidManifest.xml: internet + mic permissions + Android 11+ TTS & SpeechRecognizer <queries>
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
  '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
  '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
];

for (const perm of permissions) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace('</manifest>', `    ${perm}\n</manifest>`);
  }
}

const queriesBlock = `    <queries>
        <package android:name="com.google.android.tts" />
        <package android:name="com.google.android.googlequicksearchbox" />
        <intent>
            <action android:name="android.intent.action.TTS_SERVICE" />
        </intent>
        <intent>
            <action android:name="android.speech.RecognitionService" />
        </intent>
    </queries>`;

if (!manifest.includes('<queries>')) {
  manifest = manifest.replace('</manifest>', `${queriesBlock}\n</manifest>`);
} else {
  const additions = [];
  if (!manifest.includes('com.google.android.tts')) {
    additions.push('        <package android:name="com.google.android.tts" />');
  }
  if (!manifest.includes('com.google.android.googlequicksearchbox')) {
    additions.push('        <package android:name="com.google.android.googlequicksearchbox" />');
  }
  if (!manifest.includes('android.intent.action.TTS_SERVICE')) {
    additions.push(
      '        <intent>\n            <action android:name="android.intent.action.TTS_SERVICE" />\n        </intent>'
    );
  }
  if (!manifest.includes('android.speech.RecognitionService')) {
    additions.push(
      '        <intent>\n            <action android:name="android.speech.RecognitionService" />\n        </intent>'
    );
  }
  if (additions.length > 0) {
    manifest = manifest.replace('<queries>', `<queries>\n${additions.join('\n')}`);
  }
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// 2. Patch MainActivity.java:
//    - Hardware WebGL acceleration for smooth 60 FPS gameplay on phones
//    - Loud main-speaker audio playback (STREAM_MUSIC + AudioFocus + MODE_NORMAL)
//    - Native Android MediaPlayer bridge (window.AndroidAudio.playAsset) for bundled Bengali MP3s
//      (plays 100% loudly & offline even WITHOUT Google TTS voice pack or WebView autoplay!)
//    - Pending WebView PermissionRequest grant so FIRST mic Allow tap works immediately
//    - Native Android TextToSpeech JS bridge (window.AndroidTTS) selecting clearest bn-BD/bn-IN Voice
//    - Native Android SpeechRecognizer JS bridge (window.AndroidSpeech) for login-free ANY-word Bengali talk!
const mainActivityDir = path.resolve('android/app/src/main/java/com/babu/winterrun');
const mainActivityPath = path.join(mainActivityDir, 'MainActivity.java');

const javaSrc = `package com.babu.winterrun;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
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
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity implements TextToSpeech.OnInitListener {
    private static final String TAG = "BaburVoice";
    private static final String GOOGLE_TTS_PKG = "com.google.android.tts";
    private static final int REQ_RECORD_AUDIO = 4001;

    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private MediaPlayer mediaPlayer;
    private String activeAudioId;
    private volatile TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private volatile boolean bengaliAvailable = false;
    private boolean triedFallbackEngine = false;
    private String activeEnginePkg = GOOGLE_TTS_PKG;

    private SpeechRecognizer speechRecognizer;
    private PermissionRequest pendingMicRequest;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        // Initialize native Android TextToSpeech (prefer Google Speech Services for crisp bn-BD / bn-IN)
        initTtsEngine(true);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setLayerType(WebView.LAYER_TYPE_HARDWARE, null);
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);

            // Expose native bundled MP3 player, Bengali TTS & SpeechRecognizer directly to JS
            webView.addJavascriptInterface(new AndroidAudioBridge(), "AndroidAudio");
            webView.addJavascriptInterface(new AndroidTtsBridge(), "AndroidTTS");
            webView.addJavascriptInterface(new AndroidSpeechBridge(), "AndroidSpeech");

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
                                // Keep request pending so tapping Allow grants it IMMEDIATELY!
                                pendingMicRequest = request;
                                ActivityCompat.requestPermissions(
                                        MainActivity.this,
                                        new String[]{Manifest.permission.RECORD_AUDIO},
                                        REQ_RECORD_AUDIO
                                );
                            }
                        } else {
                            super.onPermissionRequest(request);
                        }
                    });
                }
            });
        }
    }

    private void ensureLoudSpeakerMode() {
        if (audioManager == null) return;
        try {
            if (audioManager.getMode() != AudioManager.MODE_NORMAL) {
                audioManager.setMode(AudioManager.MODE_NORMAL);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build();
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                            .setAudioAttributes(attrs)
                            .setAcceptsDelayedFocusGain(false)
                            .build();
                }
                audioManager.requestAudioFocus(focusRequest);
            } else {
                audioManager.requestAudioFocus(
                        null,
                        AudioManager.STREAM_MUSIC,
                        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
                );
            }
        } catch (Exception ignored) {}
    }

    private void releaseAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {}
    }

    private void stopMediaPlayerLocked() {
        activeAudioId = null;
        if (mediaPlayer != null) {
            try {
                mediaPlayer.setOnCompletionListener(null);
                mediaPlayer.setOnErrorListener(null);
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {}
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private File copyAssetToCache(String assetPath, String safeFile) {
        File outFile = new File(getCacheDir(), "voice_" + safeFile);
        if (outFile.exists() && outFile.length() > 100) {
            return outFile;
        }
        InputStream in = null;
        FileOutputStream out = null;
        try {
            in = getAssets().open(assetPath);
            out = new FileOutputStream(outFile);
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            out.flush();
            return outFile;
        } catch (Exception e) {
            Log.w(TAG, "copyAssetToCache failed: " + e.getMessage());
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Exception ignored) {}
            try { if (out != null) out.close(); } catch (Exception ignored) {}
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

    private boolean selectBestBengaliVoice(TextToSpeech engine) {
        int res = engine.setLanguage(new Locale("bn", "BD"));
        boolean ok = (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED);
        if (!ok) {
            res = engine.setLanguage(new Locale("bn", "IN"));
            ok = (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED);
        }
        if (!ok) {
            res = engine.setLanguage(new Locale("bn"));
            ok = (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED);
        }

        try {
            Set<Voice> voices = engine.getVoices();
            if (voices != null) {
                Voice bestLocal = null;
                Voice bestAny = null;
                for (Voice v : voices) {
                    Locale loc = v.getLocale();
                    if (loc == null || loc.getLanguage() == null) continue;
                    if (!loc.getLanguage().equalsIgnoreCase("bn")) continue;
                    boolean isBD = "BD".equalsIgnoreCase(loc.getCountry());
                    if (!v.isNetworkConnectionRequired()) {
                        if (bestLocal == null || isBD) bestLocal = v;
                    }
                    if (bestAny == null || isBD) bestAny = v;
                }
                Voice chosen = bestLocal != null ? bestLocal : bestAny;
                if (chosen != null) {
                    engine.setVoice(chosen);
                    return true;
                }
            }
        } catch (Exception ignored) {}
        return ok;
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

            bengaliAvailable = selectBestBengaliVoice(engine);
            if (!bengaliAvailable && !triedFallbackEngine) {
                Log.i(TAG, "Bengali missing in " + activeEnginePkg + ", trying default engine");
                initTtsEngine(false);
                return;
            }
            if (!bengaliAvailable) {
                engine.setLanguage(Locale.getDefault());
            }

            engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {}

                @Override
                public void onDone(String utteranceId) {
                    releaseAudioFocus();
                    notifyJsDone(utteranceId);
                }

                @Override
                @SuppressWarnings("deprecation")
                public void onError(String utteranceId) {
                    releaseAudioFocus();
                    notifyJsDone(utteranceId);
                }

                @Override
                public void onError(String utteranceId, int errorCode) {
                    releaseAudioFocus();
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
        if (requestCode == REQ_RECORD_AUDIO) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            final PermissionRequest req = pendingMicRequest;
            pendingMicRequest = null;
            if (req != null) {
                runOnUiThread(() -> {
                    try {
                        if (granted) {
                            req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                        } else {
                            req.deny();
                        }
                    } catch (Exception ignored) {}
                });
            }
            if (granted) {
                notifyJs("window.__onAndroidSpeechReady && window.__onAndroidSpeechReady()");
            } else {
                notifyJs("window.__onAndroidSpeechError && window.__onAndroidSpeechError(9)");
            }
        }
    }

    private void notifyJs(final String script) {
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(script, null);
            }
        });
    }

    private void notifyJsDone(final String utteranceId) {
        if (utteranceId == null) return;
        final String safeId = utteranceId.replaceAll("[^a-zA-Z0-9_-]", "");
        notifyJs("window.__onAndroidTtsDone && window.__onAndroidTtsDone('" + safeId + "')");
    }

    private void notifyJsAudioDone(final String playbackId) {
        if (playbackId == null) return;
        final String safeId = playbackId.replaceAll("[^a-zA-Z0-9_-]", "");
        notifyJs("window.__onAndroidAudioDone && window.__onAndroidAudioDone('" + safeId + "')");
    }

    private void destroySpeechRecognizer() {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.cancel();
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
    }

    private class AndroidAudioBridge {
        @JavascriptInterface
        public boolean playAsset(final String fileName, final String playbackId) {
            if (fileName == null || !fileName.matches("^[a-zA-Z0-9_.-]+$")) {
                return false;
            }
            final String safeId = playbackId == null ? "a0" : playbackId.replaceAll("[^a-zA-Z0-9_-]", "");
            final String assetPath = "public/voice/" + fileName;
            runOnUiThread(() -> {
                try {
                    if (tts != null) {
                        try { tts.stop(); } catch (Exception ignored) {}
                    }
                    stopMediaPlayerLocked();
                    ensureLoudSpeakerMode();

                    MediaPlayer mp = new MediaPlayer();
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build();
                    mp.setAudioAttributes(attrs);

                    boolean loaded = false;
                    try {
                        AssetFileDescriptor afd = getAssets().openFd(assetPath);
                        mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                        afd.close();
                        loaded = true;
                    } catch (Exception fdErr) {
                        Log.i(TAG, "openFd fallback to cache for " + fileName + ": " + fdErr.getMessage());
                        File cached = copyAssetToCache(assetPath, fileName);
                        if (cached != null) {
                            mp.setDataSource(cached.getAbsolutePath());
                            loaded = true;
                        }
                    }

                    if (!loaded) {
                        mp.release();
                        releaseAudioFocus();
                        notifyJsAudioDone(safeId);
                        return;
                    }

                    mp.setVolume(1.0f, 1.0f);
                    mediaPlayer = mp;
                    activeAudioId = safeId;

                    mp.setOnCompletionListener(m -> {
                        if (mediaPlayer == m) {
                            stopMediaPlayerLocked();
                        }
                        releaseAudioFocus();
                        notifyJsAudioDone(safeId);
                    });
                    mp.setOnErrorListener((m, what, extra) -> {
                        Log.w(TAG, "MediaPlayer error " + what + "/" + extra + " for " + fileName);
                        if (mediaPlayer == m) {
                            stopMediaPlayerLocked();
                        }
                        releaseAudioFocus();
                        notifyJsAudioDone(safeId);
                        return true;
                    });

                    mp.prepare();
                    mp.start();
                } catch (Exception e) {
                    Log.w(TAG, "playAsset failed for " + fileName + ": " + e.getMessage());
                    stopMediaPlayerLocked();
                    releaseAudioFocus();
                    notifyJsAudioDone(safeId);
                }
            });
            return true;
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                stopMediaPlayerLocked();
                releaseAudioFocus();
            });
        }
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
                runOnUiThread(() -> stopMediaPlayerLocked());
                ensureLoudSpeakerMode();
                engine.setPitch(Math.max(0.6f, Math.min(1.6f, pitch)));
                engine.setSpeechRate(Math.max(0.7f, Math.min(1.4f, rate)));
                Bundle params = new Bundle();
                params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
                int r = engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
                return r == TextToSpeech.SUCCESS;
            } catch (Exception ignored) {
                releaseAudioFocus();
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
            releaseAudioFocus();
        }
    }

    private class AndroidSpeechBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            try {
                return SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean startListening(final String lang) {
            if (!isAvailable()) return false;
            runOnUiThread(() -> {
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                        != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(
                            MainActivity.this,
                            new String[]{Manifest.permission.RECORD_AUDIO},
                            REQ_RECORD_AUDIO
                    );
                    return;
                }
                try {
                    stopMediaPlayerLocked();
                    if (tts != null) {
                        try { tts.stop(); } catch (Exception ignored) {}
                    }
                    releaseAudioFocus();
                    destroySpeechRecognizer();

                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                    speechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override
                        public void onReadyForSpeech(Bundle params) {
                            notifyJs("window.__onAndroidSpeechReady && window.__onAndroidSpeechReady()");
                        }

                        @Override public void onBeginningOfSpeech() {}
                        @Override public void onRmsChanged(float rmsdB) {}
                        @Override public void onBufferReceived(byte[] buffer) {}
                        @Override public void onEndOfSpeech() {}

                        @Override
                        public void onError(int error) {
                            notifyJs("window.__onAndroidSpeechError && window.__onAndroidSpeechError(" + error + ")");
                        }

                        @Override
                        public void onResults(Bundle results) {
                            ArrayList<String> matches = results != null
                                    ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                    : null;
                            String best = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                            String quoted = JSONObject.quote(best == null ? "" : best);
                            notifyJs("window.__onAndroidSpeechResult && window.__onAndroidSpeechResult(" + quoted + ")");
                        }

                        @Override public void onPartialResults(Bundle partialResults) {}
                        @Override public void onEvent(int eventType, Bundle params) {}
                    });

                    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    String language = (lang != null && !lang.trim().isEmpty()) ? lang.trim() : "bn-BD";
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
                    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
                    speechRecognizer.startListening(intent);
                } catch (Exception e) {
                    Log.w(TAG, "SpeechRecognizer start error: " + e.getMessage());
                    notifyJs("window.__onAndroidSpeechError && window.__onAndroidSpeechError(5)");
                }
            });
            return true;
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(() -> destroySpeechRecognizer());
        }
    }

    @Override
    public void onDestroy() {
        runOnUiThread(() -> {
            stopMediaPlayerLocked();
            destroySpeechRecognizer();
        });
        final TextToSpeech engine = tts;
        tts = null;
        ttsReady = false;
        if (engine != null) {
            try {
                engine.stop();
                engine.shutdown();
            } catch (Exception ignored) {}
        }
        releaseAudioFocus();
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

// 4. Verify bundled voice MP3 assets were synced by Capacitor into android/app/src/main/assets/public/voice/
const androidVoiceDir = path.resolve('android/app/src/main/assets/public/voice');
if (fs.existsSync(androidVoiceDir)) {
  const count = fs.readdirSync(androidVoiceDir).filter((f) => f.endsWith('.mp3')).length;
  console.log(`Verified ${count} bundled Bengali voice MP3 files inside Android assets/public/voice/`);
} else {
  const srcVoiceDir = path.join(repoRoot, 'public/voice');
  if (fs.existsSync(srcVoiceDir)) {
    fs.mkdirSync(androidVoiceDir, { recursive: true });
    let count = 0;
    for (const file of fs.readdirSync(srcVoiceDir)) {
      if (file.endsWith('.mp3')) {
        fs.copyFileSync(path.join(srcVoiceDir, file), path.join(androidVoiceDir, file));
        count++;
      }
    }
    console.log(`Copied ${count} bundled Bengali voice MP3 files into Android assets/public/voice/`);
  }
}

console.log('Patched AndroidManifest.xml and MainActivity.java (with native AndroidAudio MediaPlayer + TTS + SpeechRecognizer) successfully');
