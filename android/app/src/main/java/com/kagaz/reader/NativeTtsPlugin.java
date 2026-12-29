package com.kagaz.reader;

import android.media.AudioAttributes;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayDeque;
import java.util.Locale;

/**
 * Native Android text-to-speech bridge for Kagaz's Listen mode.
 *
 * The web layer calls speak({ text, rate, pitch, lang }) one short sentence at a
 * time and waits for the "done" or "error" event before sending the next one.
 * Pause is emulated in JavaScript (stop + re-speak the current sentence), so
 * this plugin only needs to start, stop, and report completion.
 */
@CapacitorPlugin(name = "NativeTts")
public class NativeTtsPlugin extends Plugin {
    private static final String TAG = "KagazNativeTts";

    private static final class PendingSpeak {
        final PluginCall call;
        final String text;
        final float rate;
        final float pitch;
        final String lang;

        PendingSpeak(PluginCall call, String text, float rate, float pitch, String lang) {
            this.call = call;
            this.text = text;
            this.rate = rate;
            this.pitch = pitch;
            this.lang = lang;
        }
    }

    private TextToSpeech tts;
    private boolean ready = false;
    private boolean unavailable = false;
    private int utteranceSeq = 0;
    private String activeUtteranceId = null;
    private final ArrayDeque<PendingSpeak> pending = new ArrayDeque<>();

    @Override
    public void load() {
        ready = false;
        unavailable = false;
        try {
            tts = new TextToSpeech(getContext(), status -> {
                if (status == TextToSpeech.SUCCESS && tts != null) {
                    tts.setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
                    );
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {
                            // Nothing to report: the UI is already in its playing state.
                        }

                        @Override
                        public void onDone(String utteranceId) {
                            emitDone(utteranceId);
                        }

                        @Override
                        @SuppressWarnings("deprecation")
                        public void onError(String utteranceId) {
                            emitError(utteranceId, "The device voice could not read this passage.");
                        }

                        @Override
                        public void onError(String utteranceId, int errorCode) {
                            emitError(utteranceId, "The device voice stopped unexpectedly (error " + errorCode + ").");
                        }

                        @Override
                        public void onStop(String utteranceId, boolean interrupted) {
                            // Deliberate stops clear activeUtteranceId first, so there is nothing to report.
                        }
                    });
                    ready = true;
                    drainPending();
                } else {
                    failAll("The device's text-to-speech engine is not available.");
                }
            });
        } catch (Exception err) {
            Log.w(TAG, "Could not start text-to-speech", err);
            failAll("The device's text-to-speech engine is not available.");
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            call.reject("There is nothing to read aloud.");
            return;
        }
        float rate = clamp(call.getFloat("rate", 1.0f), 0.5f, 2.5f);
        float pitch = clamp(call.getFloat("pitch", 1.0f), 0.5f, 2.0f);
        String lang = call.getString("lang", "en-US");
        runOnUi(() -> {
            if (unavailable) {
                call.reject("The device's text-to-speech engine is not available.");
                return;
            }
            if (!ready) {
                pending.add(new PendingSpeak(call, text, rate, pitch, lang));
                return;
            }
            startUtterance(call, text, rate, pitch, lang);
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        runOnUi(() -> {
            activeUtteranceId = null;
            // Requests that were queued while the engine warmed up never started; settle them.
            while (!pending.isEmpty()) {
                pending.poll().call.resolve();
            }
            if (tts != null) {
                try {
                    tts.stop();
                } catch (Exception err) {
                    Log.w(TAG, "stop() failed", err);
                }
            }
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        activeUtteranceId = null;
        while (!pending.isEmpty()) {
            pending.poll().call.resolve();
        }
        TextToSpeech engine = tts;
        tts = null;
        ready = false;
        if (engine != null) {
            try {
                engine.stop();
                engine.shutdown();
            } catch (Exception err) {
                Log.w(TAG, "shutdown() failed", err);
            }
        }
        super.handleOnDestroy();
    }

    // ---------------------------------------------------------------------------
    // Main-thread internals
    // ---------------------------------------------------------------------------

    private void runOnUi(Runnable action) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(action);
        } else {
            action.run();
        }
    }

    private void drainPending() {
        while (ready && !pending.isEmpty()) {
            PendingSpeak next = pending.poll();
            startUtterance(next.call, next.text, next.rate, next.pitch, next.lang);
        }
    }

    private void startUtterance(PluginCall call, String text, float rate, float pitch, String lang) {
        if (tts == null || unavailable) {
            call.reject("The device's text-to-speech engine is not available.");
            return;
        }
        try {
            Locale locale = Locale.forLanguageTag(lang == null || lang.isEmpty() ? "en-US" : lang);
            int availability = tts.setLanguage(locale);
            if (availability == TextToSpeech.LANG_MISSING_DATA || availability == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts.setLanguage(Locale.US);
            }
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);

            String utteranceId = "kagaz-" + (++utteranceSeq);
            activeUtteranceId = utteranceId;

            Bundle params = new Bundle();
            params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
            int result = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
            if (result == TextToSpeech.ERROR) {
                activeUtteranceId = null;
                call.reject("The device voice could not read this passage.");
                return;
            }
            call.resolve();
        } catch (Exception err) {
            Log.w(TAG, "speak() failed", err);
            activeUtteranceId = null;
            call.reject("The device voice could not read this passage.");
        }
    }

    private void emitDone(String utteranceId) {
        if (!consume(utteranceId)) return;
        JSObject data = new JSObject();
        data.put("utteranceId", utteranceId);
        notifyListeners("done", data);
    }

    private void emitError(String utteranceId, String message) {
        if (!consume(utteranceId)) return;
        JSObject data = new JSObject();
        data.put("message", message);
        data.put("utteranceId", utteranceId);
        notifyListeners("error", data);
    }

    /** Returns true only for the utterance the web layer is currently waiting on. */
    private boolean consume(String utteranceId) {
        if (utteranceId == null || activeUtteranceId == null || !activeUtteranceId.equals(utteranceId)) {
            return false;
        }
        activeUtteranceId = null;
        return true;
    }

    private void failAll(String message) {
        ready = false;
        unavailable = true;
        activeUtteranceId = null;
        while (!pending.isEmpty()) {
            pending.poll().call.reject(message);
        }
    }

    private static float clamp(float value, float min, float max) {
        if (Float.isNaN(value)) return min;
        return Math.max(min, Math.min(max, value));
    }
}
