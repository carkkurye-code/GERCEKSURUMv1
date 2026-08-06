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

// Global singleton to guarantee ONLY ONE SpeechRecognition instance exists
let globalRecognition: any = null;

export function useVoiceInput(onTranscript: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const baseTextRef = useRef<string>('');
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

  const getOrCreateRecognition = useCallback(() => {
    if (globalRecognition) {
      return globalRecognition;
    }
    if (!isSupported) return null;

    try {
      const SpeechRecognitionClass =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      const instance = new SpeechRecognitionClass();
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = 'tr-TR';

      console.log('Recognition Created');
      globalRecognition = instance;
      return instance;
    } catch (e) {
      return null;
    }
  }, [isSupported]);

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
      console.log('Recognition Destroyed');
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    async (currentText: string = '') => {
      setErrorMessage(null);

      if (!isSupported) {
        setErrorMessage('Tarayıcınız sesli girişi desteklemiyor.');
        return;
      }

      if (
        typeof window !== 'undefined' &&
        !window.isSecureContext &&
        location.protocol !== 'https:' &&
        location.hostname !== 'localhost' &&
        location.hostname !== '127.0.0.1'
      ) {
        setErrorMessage('Sesli giriş güvenli bir bağlantı (HTTPS) gerektirir.');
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

      const recognition = getOrCreateRecognition();
      if (!recognition) {
        setErrorMessage('Sesli giriş başlatılamadı.');
        return;
      }

      baseTextRef.current = (currentText || '').trim();

      recognition.onstart = () => {
        console.log('Recognition Started');
        setIsListening(true);
        setErrorMessage(null);
      };

      recognition.onresult = (event: any) => {
        const finalParts: string[] = [];
        let interimText = '';

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = (res[0]?.transcript || '').trim();
          if (!text) continue;

          if (res.isFinal) {
            if (finalParts.length === 0 || finalParts[finalParts.length - 1] !== text) {
              finalParts.push(text);
            }
          }
        }

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (!res.isFinal) {
            interimText = (res[0]?.transcript || '').trim();
          }
        }

        const finalJoined = finalParts.join(' ').trim();
        const sessionText = [finalJoined, interimText].filter(Boolean).join(' ').trim();

        if (sessionText && onTranscriptRef.current) {
          const base = baseTextRef.current;
          const fullText = base ? `${base} ${sessionText}` : sessionText;
          onTranscriptRef.current(fullText);
        }
      };

      recognition.onerror = (event: any) => {
        const errorType = event?.error || 'unknown';
        console.error('Speech recognition error:', errorType);

        let msg = 'Ses algılama hatası oluştu.';
        switch (errorType) {
          case 'not-allowed':
          case 'permission-denied':
            msg = 'Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon erişimine izin verin.';
            break;
          case 'no-speech':
            msg = 'Ses algılanamadı.';
            break;
          case 'audio-capture':
            msg = 'Mikrofon bulunamadı veya erişilemiyor.';
            break;
          case 'network':
            msg = 'Ağ bağlantısı hatası.';
            break;
          case 'aborted':
            msg = 'Sesli kayıt durduruldu.';
            break;
          case 'service-not-allowed':
            msg = 'Ses tanıma servisine izin verilmiyor.';
            break;
          default:
            msg = 'Ses algılama hatası oluştu.';
        }
        setErrorMessage(msg);
        setIsListening(false);
      };

      recognition.onend = () => {
        console.log('Recognition Ended');
        setIsListening(false);
      };

      try {
        recognition.start();
      } catch (err: any) {
        const errorMsg = typeof err === 'string' ? err : err?.message || 'unknown';
        if (errorMsg.includes('already started')) {
          setIsListening(true);
        } else {
          console.error('Failed to start speech recognition:', errorMsg);
          setErrorMessage('Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon erişimine izin verin.');
          setIsListening(false);
        }
      }
    },
    [isSupported, getOrCreateRecognition]
  );

  const toggleListening = useCallback(
    (currentText: string = '') => {
      if (isListeningRef.current) {
        stopListening();
      } else {
        startListening(currentText);
      }
    },
    [stopListening, startListening]
  );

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
