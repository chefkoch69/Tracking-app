import { useEffect, useRef, useState } from 'react';

/**
 * Sprache → Text.
 *  - Die Spracherkennung des Browsers, wenn vorhanden.
 *  - Sonst: null – dann hilft das Mikrofon der Handy-Tastatur.
 */
type Mode = 'browser' | null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export function useDictation(onFinal: (text: string) => void) {
  const [mode, setMode] = useState<Mode>(null);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const browser = useRef<Any>(null);
  const cb = useRef(onFinal);
  cb.current = onFinal;

  useEffect(() => {
    {
      const SR = (window as Any).SpeechRecognition ?? (window as Any).webkitSpeechRecognition;
      if (SR) setMode('browser');
    }
    return () => {
      try {
        browser.current?.stop();
      } catch {
        /* schon beendet */
      }
    };
  }, []);

  /** Muss direkt aus einem Klick aufgerufen werden (nichts davor abwarten). */
  const start = () => {
    setError(null);
    if (mode === 'browser') {
      const SR = (window as Any).SpeechRecognition ?? (window as Any).webkitSpeechRecognition;
      const r = new SR();
      r.lang = 'de-DE';
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (ev: Any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (res.isFinal) cb.current(' ' + res[0].transcript.trim());
          else interim += res[0].transcript;
        }
        setPartial(interim);
      };
      r.onerror = (ev: Any) => setError(ev?.error === 'not-allowed' ? 'Mikrofon nicht erlaubt.' : 'Diktieren hat gerade nicht geklappt.');
      r.onend = () => {
        setListening(false);
        setPartial('');
      };
      browser.current = r;
      try {
        r.start();
        setListening(true);
      } catch {
        setError('Diktieren konnte nicht starten.');
      }
    }
  };

  const stop = () => {
    if (mode === 'browser') browser.current?.stop();
  };

  return { available: mode !== null, listening, partial, error, start, stop };
}
