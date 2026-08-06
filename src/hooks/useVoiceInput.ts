import { useState, useRef, useEffect, useCallback } from 'react';

const checkMicPermission = async (): Promise<'granted' | 'denied' | 'prompt'> => {
  if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      return status.state;
    } catch (e) {
      return 'prompt';
    }
  }
  return 'prompt';
};

// Global singleton instance for Web Speech API SpeechRecognition
let globalRecognition: any = null;

export function useVoiceInput(onTranscript: (sessionText: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sessionFinalsRef = useRef<string[]>([]);
  const onTranscriptRef = useRef(onTranscript);
  const isListeningRef = useRef(isListening);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  const isSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const stopListening = useCallback(() => {
    if (globalRecognition) {
      try {
        globalRecognition.stop();
      } catch (e) {}
    }
    setIsListening(false);
  }, []);

  const destroyRecognition = useCallback(() => {
    if (globalRecognition) {
      try {
        globalRecognition.onresult = null;
        globalRecognition.onerror = null;
        globalRecognition.onstart = null;
        globalRecognition.onend = null;
        globalRecognition.stop();
      } catch (e) {}
      globalRecognition = null;
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(async () => {
    setErrorMessage(null);

    if (!isSupported) {
      setErrorMessage('Tarayıcınız sesli girişi desteklemiyor.');
      return;
    }

    if (isListeningRef.current) {
      return;
    }

    const permState = await checkMicPermission();
    if (permState === 'denied') {
      setErrorMessage('Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon erişimine izin verin.');
      setIsListening(false);
      return;
    }

    if (!globalRecognition) {
      try {
        const SpeechRecognitionClass =
          (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        globalRecognition = new SpeechRecognitionClass();
        globalRecognition.continuous = true;
        globalRecognition.interimResults = true;
        globalRecognition.lang = 'tr-TR';
      } catch (e) {
        setErrorMessage('Sesli giriş başlatılamadı.');
        return;
      }
    }

    sessionFinalsRef.current = [];

    const recognition = globalRecognition;

    recognition.onstart = () => {
      setIsListening(true);
      setErrorMessage(null);
    };

    recognition.onresult = (event: any) => {
      console.log("ONRESULT", event.resultIndex);
      console.log("RESULTS_LENGTH", event.results ? event.results.length : 0);
      console.log("RESULT_INDEX", event.resultIndex);

      try {
        const serializedResults = Array.from(event.results || []).map((res: any) => ({
          isFinal: res.isFinal,
          transcript: res[0]?.transcript,
          confidence: res[0]?.confidence
        }));
        console.log("EVENT_RESULTS_MAPPED", JSON.stringify(serializedResults));
        console.log(JSON.stringify(event.results));
      } catch (e) {
        console.log("JSON_STRINGIFY_FALLBACK", event.results);
      }

      let interim = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = (result[0]?.transcript || '').trim();
        if (!text) continue;

        if (result.isFinal) {
          sessionFinalsRef.current[i] = text;
        } else {
          interim = text;
        }
      }

      const finals = sessionFinalsRef.current.filter(Boolean).join(' ').trim();
      const sessionTranscript = [finals, interim].filter(Boolean).join(' ').trim();

      if (sessionTranscript && onTranscriptRef.current) {
        console.log("TRANSCRIPT", sessionTranscript);
        onTranscriptRef.current(sessionTranscript);
      }
    };

    recognition.onerror = (event: any) => {
      const errorType = event?.error || 'unknown';
      let msg = 'Ses algılama hatası oluştu.';
      if (errorType === 'not-allowed' || errorType === 'permission-denied') {
        msg = 'Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon erişimine izin verin.';
      } else if (errorType === 'no-speech') {
        msg = 'Ses algılanamadı.';
      }
      setErrorMessage(msg);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch (err: any) {
      const errorMsg = typeof err === 'string' ? err : err?.message || 'unknown';
      if (!errorMsg.includes('already started')) {
        setIsListening(false);
      } else {
        setIsListening(true);
      }
    }
  }, [isSupported]);

  const toggleListening = useCallback(() => {
    if (isListeningRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [stopListening, startListening]);

  useEffect(() => {
    return () => {
      destroyRecognition();
    };
  }, [destroyRecognition]);

  return {
    isListening,
    isSupported,
    errorMessage,
    startListening,
    stopListening,
    toggleListening,
  };
}
