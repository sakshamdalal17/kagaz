import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { SpeechChunk } from '../lib/ttsChunks';

export type NarratorStatus = 'idle' | 'playing' | 'paused';

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

interface NativeTtsPlugin {
  speak(options: { text: string; rate: number; pitch: number; lang: string }): Promise<void>;
  stop(): Promise<void>;
  addListener(
    eventName: 'done' | 'error',
    listener: (data: { message?: string }) => void,
  ): Promise<{ remove: () => Promise<void> | void }>;
}

const NativeTts = registerPlugin<NativeTtsPlugin>('NativeTts');

type PauseMode = 'hold' | 'restart';

interface SpeakArgs {
  text: string;
  rate: number;
  voiceURI: string;
  lang: string;
  onEnd: () => void;
  onError: (message: string) => void;
}

interface Engine {
  kind: 'web' | 'native';
  speak(args: SpeakArgs): void;
  pause(): PauseMode;
  resume(): void;
  stop(): void;
  dispose(): void;
}

const isNativeRuntime = (): boolean => {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('NativeTts');
  } catch {
    return false;
  }
};

function webSpeechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function createWebEngine(): Engine {
  const synth = window.speechSynthesis;
  let token = 0;
  return {
    kind: 'web',
    speak(args) {
      const my = ++token;
      try {
        if (synth.paused) synth.resume();
      } catch {
        /* ignore */
      }
      const utterance = new SpeechSynthesisUtterance(args.text);
      utterance.rate = args.rate;
      utterance.pitch = 1;
      utterance.lang = args.lang || 'en-US';
      const voice = args.voiceURI ? synth.getVoices().find((v) => v.voiceURI === args.voiceURI) : undefined;
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.onend = () => {
        if (my === token) args.onEnd();
      };
      utterance.onerror = (event) => {
        if (my !== token) return;
        const err = (event as SpeechSynthesisErrorEvent).error || 'speech-error';
        if (err === 'interrupted' || err === 'canceled') return;
        args.onError(err);
      };
      synth.speak(utterance);
    },
    pause() {
      synth.pause();
      return 'hold';
    },
    resume() {
      synth.resume();
    },
    stop() {
      token++;
      try {
        synth.cancel();
      } catch {
        /* ignore */
      }
    },
    dispose() {
      this.stop();
    },
  };
}

function createNativeEngine(): Engine {
  let token = 0;
  let pending: { onEnd: () => void; onError: (message: string) => void } | null = null;
  const cleanupFns: Array<() => void> = [];
  const ready = Promise.all([
    NativeTts.addListener('done', () => {
      const p = pending;
      pending = null;
      p?.onEnd();
    }),
    NativeTts.addListener('error', (data) => {
      const p = pending;
      pending = null;
      p?.onError(data?.message || 'The device voice could not read this passage.');
    }),
  ])
    .then((handles) => {
      handles.forEach((h) => cleanupFns.push(() => void h.remove()));
    })
    .catch(() => {
      /* speak() reports the failure if this matters */
    });

  return {
    kind: 'native',
    speak(args) {
      const my = ++token;
      pending = { onEnd: args.onEnd, onError: args.onError };
      ready
        .then(() => {
          if (my !== token) return;
          return NativeTts.speak({ text: args.text, rate: args.rate, pitch: 1, lang: args.lang || 'en-US' });
        })
        .catch((err: unknown) => {
          if (my !== token) return;
          pending = null;
          args.onError(err instanceof Error ? err.message : 'The device voice could not read this passage.');
        });
    },
    pause() {
      // Android's TextToSpeech has no pause(); stopping and re-speaking the current
      // (short) sentence on Resume gives reliable pause/resume behaviour.
      token++;
      pending = null;
      void NativeTts.stop().catch(() => undefined);
      return 'restart';
    },
    resume() {
      /* the narrator restarts the current chunk via speak() */
    },
    stop() {
      token++;
      pending = null;
      void NativeTts.stop().catch(() => undefined);
    },
    dispose() {
      this.stop();
      cleanupFns.forEach((fn) => fn());
    },
  };
}

function pickDefaultVoice(voices: VoiceOption[]): VoiceOption | undefined {
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  const pool = english.length ? english : voices;
  return (
    pool.find((v) => /en[-_]IN/i.test(v.lang)) ||
    pool.find((v) => /en[-_]GB/i.test(v.lang)) ||
    pool.find((v) => /en[-_]US/i.test(v.lang)) ||
    pool.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    pool[0]
  );
}

function friendlySpeechError(code: string): string {
  if (code === 'not-allowed' || code === 'NotAllowedError') return 'Audio was blocked by the browser. Tap Resume or Play again.';
  if (code === 'language-unavailable' || code === 'voice-unavailable') return 'That voice is unavailable on this device. Try another voice.';
  if (code === 'audio-busy') return 'Audio is busy in another app. Close it and try again.';
  if (code === 'network') return 'This voice needs a network connection. Choose an offline voice if one is available.';
  return 'Listening could not continue on this device. Try again or choose another voice.';
}

export interface UseNarratorOptions {
  chunks: SpeechChunk[];
  currentPage: number;
  goToPage: (pageIndex: number, reason?: 'user' | 'listen') => void;
}

export function useNarrator({ chunks, currentPage, goToPage }: UseNarratorOptions) {
  const native = useMemo(isNativeRuntime, []);
  const supported = native || webSpeechAvailable();

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<NarratorStatus>('idle');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [rate, setRateState] = useState<number>(() => {
    const stored = Number(localStorage.getItem('kagaz.narrator.rate'));
    return [0.75, 1, 1.25, 1.5, 1.75].includes(stored) ? stored : 1;
  });
  const [voiceURI, setVoiceURIState] = useState<string>(() => localStorage.getItem('kagaz.narrator.voice') || '');

  const engineRef = useRef<Engine | null>(null);
  const chunksRef = useRef(chunks);
  const currentPageRef = useRef(currentPage);
  const goToPageRef = useRef(goToPage);
  const statusRef = useRef<NarratorStatus>('idle');
  const activeIndexRef = useRef<number | null>(null);
  const tokenRef = useRef(0);
  const pauseModeRef = useRef<PauseMode>('hold');
  const rateRef = useRef(rate);
  const voiceRef = useRef(voiceURI);
  const voiceLangRef = useRef('en-US');
  const speakAtRef = useRef<(index: number) => void>(() => undefined);
  const finishRef = useRef<() => void>(() => undefined);
  const mountedRef = useRef(true);

  chunksRef.current = chunks;
  currentPageRef.current = currentPage;
  goToPageRef.current = goToPage;
  rateRef.current = rate;
  voiceRef.current = voiceURI;

  const updateStatus = useCallback((next: NarratorStatus) => {
    statusRef.current = next;
    if (mountedRef.current) setStatus(next);
  }, []);

  // Create the speech engine once and dispose it when leaving the reader.
  useEffect(() => {
    mountedRef.current = true;
    if (supported && !engineRef.current) {
      engineRef.current = native ? createNativeEngine() : createWebEngine();
    }
    return () => {
      mountedRef.current = false;
      tokenRef.current++;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [native, supported]);

  // Voices.
  useEffect(() => {
    if (!supported) return;
    if (native) {
      const device: VoiceOption[] = [{ voiceURI: 'device', name: 'Device voice', lang: 'en-US' }];
      setVoices(device);
      setVoiceURIState((prev) => {
        const next = prev && prev === 'device' ? prev : 'device';
        voiceRef.current = next;
        return next;
      });
      voiceLangRef.current = 'en-US';
      return;
    }
    const synth = window.speechSynthesis;
    let cancelled = false;
    const load = () => {
      if (cancelled) return;
      const list = synth.getVoices().map((v) => ({ voiceURI: v.voiceURI, name: v.name, lang: v.lang }));
      setVoices(list);
      if (!list.length) return;
      const stored = localStorage.getItem('kagaz.narrator.voice') || '';
      const chosen = list.find((v) => v.voiceURI === stored) || pickDefaultVoice(list);
      if (chosen) {
        voiceRef.current = chosen.voiceURI;
        voiceLangRef.current = chosen.lang || 'en-US';
        setVoiceURIState(chosen.voiceURI);
      }
    };
    load();
    const onChange = () => load();
    try {
      synth.addEventListener('voiceschanged', onChange);
    } catch {
      synth.onvoiceschanged = onChange;
    }
    const timer = window.setTimeout(load, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      try {
        synth.removeEventListener('voiceschanged', onChange);
      } catch {
        /* ignore */
      }
      if (synth.onvoiceschanged === onChange) synth.onvoiceschanged = null;
    };
  }, [native, supported]);

  const finish = useCallback(() => {
    tokenRef.current++;
    activeIndexRef.current = null;
    if (!mountedRef.current) return;
    setActiveIndex(null);
    setFinished(true);
    setError(null);
    updateStatus('idle');
  }, [updateStatus]);
  finishRef.current = finish;

  const speakAt = useCallback(
    (index: number) => {
      const list = chunksRef.current;
      if (index >= list.length) {
        finishRef.current();
        return;
      }
      const engine = engineRef.current;
      if (!engine) {
        setError('Listening is not supported in this browser.');
        updateStatus('idle');
        return;
      }
      const chunk = list[index];
      const myToken = ++tokenRef.current;
      activeIndexRef.current = index;
      if (mountedRef.current) {
        setActiveIndex(index);
        setFinished(false);
        setError(null);
      }
      updateStatus('playing');
      if (chunk.pageIndex !== currentPageRef.current) {
        goToPageRef.current(chunk.pageIndex, 'listen');
      }
      engine.speak({
        text: chunk.text,
        rate: rateRef.current,
        voiceURI: voiceRef.current,
        lang: voiceLangRef.current,
        onEnd: () => {
          if (myToken !== tokenRef.current) return;
          const next = index + 1;
          if (next >= chunksRef.current.length) finishRef.current();
          else speakAtRef.current(next);
        },
        onError: (message) => {
          if (myToken !== tokenRef.current) return;
          activeIndexRef.current = null;
          if (mountedRef.current) {
            setActiveIndex(null);
            setError(friendlySpeechError(message));
          }
          updateStatus('idle');
        },
      });
    },
    [updateStatus],
  );
  speakAtRef.current = speakAt;

  const play = useCallback(() => {
    if (!supported) {
      setOpen(true);
      setError('Listening is not supported in this browser. Try Chrome, Edge, or the Kagaz Android app.');
      return;
    }
    const list = chunksRef.current;
    if (!list.length) {
      setError('There is no readable text on this page yet.');
      return;
    }
    let start = list.findIndex((c) => c.pageIndex >= currentPageRef.current);
    if (start < 0) start = 0;
    setOpen(true);
    speakAtRef.current(start);
  }, [supported]);

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    const engine = engineRef.current;
    if (!engine) return;
    const mode = engine.pause();
    pauseModeRef.current = mode;
    // "hold" keeps the live utterance alive so Resume continues mid-sentence.
    // "restart" discards it; Resume re-speaks the current short sentence.
    if (mode === 'restart') tokenRef.current++;
    updateStatus('paused');
  }, [updateStatus]);

  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return;
    const engine = engineRef.current;
    if (!engine) return;
    if (pauseModeRef.current === 'restart') {
      const idx = activeIndexRef.current ?? 0;
      speakAtRef.current(idx);
    } else {
      engine.resume();
      updateStatus('playing');
    }
  }, [updateStatus]);

  const stop = useCallback(() => {
    tokenRef.current++;
    engineRef.current?.stop();
    activeIndexRef.current = null;
    pauseModeRef.current = 'hold';
    if (mountedRef.current) {
      setActiveIndex(null);
      setFinished(false);
      setError(null);
    }
    updateStatus('idle');
  }, [updateStatus]);

  const close = useCallback(() => {
    stop();
    if (mountedRef.current) setOpen(false);
  }, [stop]);

  const togglePlayPause = useCallback(() => {
    const st = statusRef.current;
    if (st === 'playing') pause();
    else if (st === 'paused') resume();
    else play();
  }, [pause, play, resume]);

  const openAndPlay = useCallback(() => {
    if (statusRef.current === 'paused') {
      setOpen(true);
      resume();
    } else if (statusRef.current === 'playing') {
      setOpen(true);
    } else {
      play();
    }
  }, [play, resume]);

  // If pagination changes mid-sentence (font size, window resize), stop safely so
  // speech never drifts out of sync with the visible page.
  const prevChunksRef = useRef(chunks);
  useEffect(() => {
    if (prevChunksRef.current === chunks) return;
    prevChunksRef.current = chunks;
    if (statusRef.current !== 'idle') {
      tokenRef.current++;
      engineRef.current?.stop();
      activeIndexRef.current = null;
      setActiveIndex(null);
      setFinished(false);
      setError('The page layout changed. Press Play to continue from this page.');
      updateStatus('idle');
    }
  }, [chunks, updateStatus]);

  const setRate = useCallback((next: number) => {
    rateRef.current = next;
    setRateState(next);
    try {
      localStorage.setItem('kagaz.narrator.rate', String(next));
    } catch {
      /* ignore */
    }
  }, []);

  const setVoiceURI = useCallback(
    (next: string) => {
      voiceRef.current = next;
      setVoiceURIState(next);
      const v = voices.find((item) => item.voiceURI === next);
      voiceLangRef.current = v?.lang || 'en-US';
      try {
        localStorage.setItem('kagaz.narrator.voice', next);
      } catch {
        /* ignore */
      }
    },
    [voices],
  );

  const activeChunk = activeIndex != null ? chunks[activeIndex] ?? null : null;

  return {
    supported,
    native,
    open,
    status,
    activeIndex,
    activeChunk,
    finished,
    error,
    voices,
    voiceURI: voiceURI || voices[0]?.voiceURI || '',
    rate,
    setRate,
    setVoiceURI,
    play,
    pause,
    resume,
    stop,
    close,
    togglePlayPause,
    openAndPlay,
    totalChunks: chunks.length,
  };
}

export type Narrator = ReturnType<typeof useNarrator>;
