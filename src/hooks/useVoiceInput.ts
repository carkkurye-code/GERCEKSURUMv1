import { useState, useRef, useEffect, useCallback } from 'react';

const checkMicPermission = async (): Promise<'granted' | 'denied' | 'prompt'> => {
  if (typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      return status.state;
    } catch (e) {
      return 'prompt';
    }
  }
  return 'prompt';
};

// Global singleton to guarantee only ONE SpeechRecognition instance exists in UĞRA Platform
let globalRecognitionInstance: any = null;

export function useVoiceInput(onTranscript: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const initialTextRef = useRef<string>('');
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
    if (globalRecognitionInstance) {
      return globalRecognitionInstance;
    }

    if (!isSupported) return null;

    try {
      const SpeechRecognitionClass =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      const recognition = new SpeechRecognitionClass();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'tr-TR';

      console.log('Recognition Created');

      globalRecognitionInstance = recognition;
      return recognition;
    } catch (e) {
      return null;
    }
  }, [isSupported]);

  const destroyRecognition = useCallback(() => {
    if (globalRecognitionInstance) {
      try {
        globalRecognitionInstance.onresult = null;
        globalRecognitionInstance.onerror = null;
        globalRecognitionInstance.onstart = null;
        globalRecognitionInstance.onend = null;
        globalRecognitionInstance.stop();
      } catch (e) {}
      globalRecognitionInstance = null;
      console.log('Recognition Destroyed');
    }
    setIsListening(false);
  }, []);

  const stopListening = useCallback(() => {
    if (globalRecognitionInstance) {
      try {
        globalRecognitionInstance.stop();
      } catch (e) {}
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(async (currentText: string = '') => {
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

    // Rule: If already listening, DO NOT start again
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

    // Capture the existing text in textarea when session starts
    initialTextRef.current = currentText ? currentText.trim() : '';

    // Attach listeners
    recognition.onstart = () => {
      console.log('Recognition Started');
      setIsListening(true);
      setErrorMessage(null);
    };

    recognition.onresult = (event: any) => {
      let finalText = '';
      let interimText = '';

      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        if (result.isFinal) {
          finalText += transcript + ' ';
        } else {
          interimText += transcript;
        }
      }

      const sessionRecognized = (finalText + interimText).trim();

      if (sessionRecognized && onTranscriptRef.current) {
        const baseText = initialTextRef.current;
        const combined = baseText
          ? `${baseText}\n${sessionRecognized}`
          : sessionRecognized;

        onTranscriptRef.current(combined);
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
      const errorMsg = typeof err === 'string' ? err : (err?.message || 'unknown');
      if (errorMsg.includes('already started')) {
        setIsListening(true);
      } else {
        console.error('Failed to start speech recognition:', errorMsg);
        setErrorMessage('Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon erişimine izin verin.');
        setIsListening(false);
      }
    }
  }, [isSupported, getOrCreateRecognition]);

  const toggleListening = useCallback((currentText: string = '') => {
    if (isListeningRef.current) {
      stopListening();
    } else {
      startListening(currentText);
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
