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

export function useVoiceInput(onTranscript: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const initialTextRef = useRef<string>('');
  const finalTranscriptRef = useRef<string>('');

  const isSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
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

    stopListening();

    const permState = await checkMicPermission();
    if (permState === 'denied') {
      setErrorMessage('Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon erişimine izin verin.');
      setIsListening(false);
      return;
    }

    try {
      const SpeechRecognitionClass =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      const recognition = new SpeechRecognitionClass();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'tr-TR';

      initialTextRef.current = currentText.trim();
      finalTranscriptRef.current = '';

      recognition.onstart = () => {
        setIsListening(true);
        setErrorMessage(null);
      };

      recognition.onresult = (event: any) => {
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || '';

          if (result.isFinal) {
            finalTranscriptRef.current += transcript;
          } else {
            interimTranscript += transcript;
          }
        }

        const currentRecognized = [finalTranscriptRef.current, interimTranscript]
          .map((s) => s.trim())
          .filter(Boolean)
          .join(' ');

        const combined = [initialTextRef.current, currentRecognized]
          .map((s) => s.trim())
          .filter(Boolean)
          .join(' ');

        if (combined) {
          onTranscript(combined);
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
        stopListening();
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      const errorMsg = typeof err === 'string' ? err : (err?.message || 'unknown');
      console.error('Failed to start speech recognition:', errorMsg);
      setErrorMessage('Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon erişimine izin verin.');
      setIsListening(false);
    }
  }, [isSupported, stopListening, onTranscript]);

  const toggleListening = useCallback((currentText: string = '') => {
    if (isListening) {
      stopListening();
    } else {
      startListening(currentText);
    }
  }, [isListening, startListening, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  return {
    isListening,
    isSupported,
    errorMessage,
    startListening,
    stopListening,
    toggleListening,
  };
}
