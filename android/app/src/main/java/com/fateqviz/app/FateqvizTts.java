package com.fateqviz.app;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Offline native Android TextToSpeech helper for Fateqviz.
 * Uses only installed offline system voices and never requires network permissions.
 */
public final class FateqvizTts {

    public interface SpeakCallback {
        void onComplete(boolean ok, String error);
    }

    private static final String TAG = "FateqvizTts";
    private static final long INIT_TIMEOUT_SECONDS = 5L;
    private static final String FALLBACK_EN_URI = "android-default-en-US";
    private static final String FALLBACK_RU_URI = "android-default-ru-RU";

    private static final class VoiceEntry {

        final String voiceUri;
        final String name;
        final String lang;
        final boolean isDefault;

        VoiceEntry(String voiceUri, String name, String lang, boolean isDefault) {
            this.voiceUri = voiceUri;
            this.name = name;
            this.lang = lang;
            this.isDefault = isDefault;
        }
    }

    private final Context appContext;
    private final Object lock = new Object();
    private final AtomicLong utteranceSeq = new AtomicLong(0L);

    private volatile boolean destroyed = false;
    private TextToSpeech tts;
    private boolean initialized = false;
    private String activeUtteranceId = null;
    private SpeakCallback activeCallback = null;

    public FateqvizTts(Context context) {
        this.appContext = context.getApplicationContext();
    }

    private TextToSpeech ensureInitialized() {
        if (destroyed) {
            return null;
        }
        synchronized (lock) {
            if (tts != null && initialized) {
                return tts;
            }
            if (tts != null) {
                safeShutdown(tts);
                tts = null;
                initialized = false;
            }
        }

        final CountDownLatch latch = new CountDownLatch(1);
        final AtomicInteger statusRef = new AtomicInteger(TextToSpeech.ERROR);
        TextToSpeech engine;
        try {
            engine = new TextToSpeech(appContext, (status) -> {
                statusRef.set(status);
                latch.countDown();
            });
        } catch (Exception e) {
            Log.e(TAG, "Failed to create TextToSpeech engine", e);
            return null;
        }

        boolean completed;
        try {
            completed = latch.await(INIT_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            safeShutdown(engine);
            return null;
        }

        if (!completed || statusRef.get() != TextToSpeech.SUCCESS || destroyed) {
            safeShutdown(engine);
            return null;
        }

        engine.setOnUtteranceProgressListener(
            new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                    // Nothing to emit on start.
                }

                @Override
                public void onDone(String utteranceId) {
                    completeUtterance(utteranceId, true, null);
                }

                @Override
                @SuppressWarnings("deprecation")
                public void onError(String utteranceId) {
                    completeUtterance(utteranceId, false, "TTS error");
                }

                @Override
                public void onError(String utteranceId, int errorCode) {
                    completeUtterance(utteranceId, false, "TTS error");
                }

                @Override
                public void onStop(String utteranceId, boolean interrupted) {
                    completeUtterance(utteranceId, true, null);
                }
            }
        );

        synchronized (lock) {
            if (destroyed) {
                safeShutdown(engine);
                return null;
            }
            tts = engine;
            initialized = true;
            return engine;
        }
    }

    private static boolean isOfflineVoice(Voice voice) {
        if (voice == null) {
            return false;
        }
        String uri = voice.getName();
        Locale locale = voice.getLocale();
        if (uri == null || uri.trim().isEmpty() || locale == null) {
            return false;
        }
        if (voice.isNetworkConnectionRequired()) {
            return false;
        }
        Set<String> features = voice.getFeatures();
        if (features != null) {
            if (features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) {
                return false;
            }
            if (features.contains(TextToSpeech.Engine.KEY_FEATURE_NETWORK_SYNTHESIS)) {
                return false;
            }
            if (features.contains("networkTts")) {
                return false;
            }
        }
        return true;
    }

    private static String formatVoiceLabel(Voice voice) {
        String rawName = voice.getName();
        Locale locale = voice.getLocale();
        if (locale == null) {
            return rawName;
        }
        String display = locale.getDisplayName(Locale.US);
        if (display == null || display.trim().isEmpty()) {
            return rawName;
        }
        return display.trim() + " - " + rawName;
    }

    public JSArray getVoices() {
        JSArray out = new JSArray();
        TextToSpeech engine = ensureInitialized();
        if (engine == null) {
            return out;
        }

        List<VoiceEntry> entries = new ArrayList<>();
        Set<String> seen = new HashSet<>();

        Voice defaultVoice = null;
        try {
            defaultVoice = engine.getDefaultVoice();
        } catch (Exception ignored) {
            // Some engines may throw when no default voice is configured.
        }
        String defaultUri = defaultVoice != null ? defaultVoice.getName() : null;

        Set<Voice> rawVoices = null;
        try {
            rawVoices = engine.getVoices();
        } catch (Exception e) {
            Log.e(TAG, "getVoices failed", e);
        }

        if (rawVoices != null) {
            for (Voice v : rawVoices) {
                if (!isOfflineVoice(v)) {
                    continue;
                }
                String uri = v.getName().trim();
                if (seen.contains(uri)) {
                    continue;
                }
                seen.add(uri);
                String langTag = v.getLocale().toLanguageTag();
                if (langTag == null || langTag.trim().isEmpty()) {
                    continue;
                }
                boolean isDefault = defaultUri != null && defaultUri.equals(uri);
                entries.add(new VoiceEntry(uri, formatVoiceLabel(v), langTag, isDefault));
            }
        }

        if (entries.isEmpty()) {
            addFallbackLanguageVoice(engine, entries, Locale.US, FALLBACK_EN_URI, "System English (United States)", "en-US", true);
            addFallbackLanguageVoice(
                engine,
                entries,
                new Locale("ru", "RU"),
                FALLBACK_RU_URI,
                "System Russian (Russia)",
                "ru-RU",
                entries.isEmpty()
            );
        }

        Collections.sort(
            entries,
            new Comparator<VoiceEntry>() {
                @Override
                public int compare(VoiceEntry a, VoiceEntry b) {
                    int langCmp = a.lang.compareToIgnoreCase(b.lang);
                    if (langCmp != 0) return langCmp;
                    if (a.isDefault != b.isDefault) return a.isDefault ? -1 : 1;
                    int nameCmp = a.name.compareToIgnoreCase(b.name);
                    if (nameCmp != 0) return nameCmp;
                    return a.voiceUri.compareTo(b.voiceUri);
                }
            }
        );

        for (VoiceEntry entry : entries) {
            JSObject obj = new JSObject();
            obj.put("voiceURI", entry.voiceUri);
            obj.put("name", entry.name);
            obj.put("lang", entry.lang);
            obj.put("localService", true);
            obj.put("default", entry.isDefault);
            out.put(obj);
        }
        return out;
    }

    private static void addFallbackLanguageVoice(
        TextToSpeech engine,
        List<VoiceEntry> entries,
        Locale locale,
        String uri,
        String label,
        String langTag,
        boolean isDefault
    ) {
        try {
            int avail = engine.isLanguageAvailable(locale);
            if (avail >= TextToSpeech.LANG_AVAILABLE) {
                entries.add(new VoiceEntry(uri, label, langTag, isDefault));
            }
        } catch (Exception ignored) {
            // Ignore language probe errors on minimal TTS engines.
        }
    }

    public void speak(String text, String langTag, String voiceUri, SpeakCallback callback) {
        if (callback == null) {
            return;
        }
        stop();

        TextToSpeech engine = ensureInitialized();
        if (engine == null) {
            callback.onComplete(false, "TTS error");
            return;
        }

        boolean voiceApplied = false;
        if (voiceUri != null && !voiceUri.trim().isEmpty()) {
            String trimmedUri = voiceUri.trim();
            if (FALLBACK_EN_URI.equals(trimmedUri)) {
                engine.setLanguage(Locale.US);
                voiceApplied = true;
            } else if (FALLBACK_RU_URI.equals(trimmedUri)) {
                engine.setLanguage(new Locale("ru", "RU"));
                voiceApplied = true;
            } else {
                try {
                    Set<Voice> voices = engine.getVoices();
                    if (voices != null) {
                        for (Voice v : voices) {
                            if (isOfflineVoice(v) && trimmedUri.equals(v.getName())) {
                                int res = engine.setVoice(v);
                                if (res == TextToSpeech.SUCCESS) {
                                    voiceApplied = true;
                                }
                                break;
                            }
                        }
                    }
                } catch (Exception e) {
                    Log.e(TAG, "Failed to select requested voice", e);
                }
            }
        }

        if (!voiceApplied) {
            Locale targetLocale = parseLocale(langTag);
            try {
                engine.setLanguage(targetLocale);
            } catch (Exception e) {
                Log.e(TAG, "Failed to set TTS language", e);
            }
        }

        String utteranceId = "fq-" + utteranceSeq.incrementAndGet();
        synchronized (lock) {
            if (destroyed) {
                callback.onComplete(false, "TTS error");
                return;
            }
            activeUtteranceId = utteranceId;
            activeCallback = callback;
        }

        int rc;
        try {
            rc = engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId);
        } catch (Exception e) {
            Log.e(TAG, "TextToSpeech.speak failed", e);
            rc = TextToSpeech.ERROR;
        }

        if (rc != TextToSpeech.SUCCESS) {
            completeUtterance(utteranceId, false, "TTS error");
        }
    }

    public void stop() {
        SpeakCallback pending;
        TextToSpeech engine;
        synchronized (lock) {
            pending = activeCallback;
            activeCallback = null;
            activeUtteranceId = null;
            engine = initialized ? tts : null;
        }
        if (engine != null) {
            try {
                engine.stop();
            } catch (Exception ignored) {
                // Ignore stop failures during teardown or idle state.
            }
        }
        if (pending != null) {
            pending.onComplete(true, null);
        }
    }

    public void shutdown() {
        destroyed = true;
        SpeakCallback pending;
        TextToSpeech engine;
        synchronized (lock) {
            pending = activeCallback;
            activeCallback = null;
            activeUtteranceId = null;
            engine = tts;
            tts = null;
            initialized = false;
        }
        if (engine != null) {
            safeShutdown(engine);
        }
        if (pending != null) {
            pending.onComplete(true, null);
        }
    }

    private void completeUtterance(String utteranceId, boolean ok, String error) {
        SpeakCallback cb = null;
        synchronized (lock) {
            if (activeUtteranceId != null && activeUtteranceId.equals(utteranceId)) {
                cb = activeCallback;
                activeCallback = null;
                activeUtteranceId = null;
            }
        }
        if (cb != null) {
            cb.onComplete(ok, error);
        }
    }

    private static Locale parseLocale(String langTag) {
        if ("ru-RU".equalsIgnoreCase(langTag) || "ru".equalsIgnoreCase(langTag)) {
            return new Locale("ru", "RU");
        }
        if (langTag != null && !langTag.trim().isEmpty()) {
            Locale parsed = Locale.forLanguageTag(langTag.trim());
            if (parsed != null && !parsed.getLanguage().isEmpty()) {
                return parsed;
            }
        }
        return Locale.US;
    }

    private static void safeShutdown(TextToSpeech engine) {
        try {
            engine.stop();
        } catch (Exception ignored) {
            // Ignore stop failures on shutdown.
        }
        try {
            engine.shutdown();
        } catch (Exception ignored) {
            // Ignore shutdown failures.
        }
    }
}
