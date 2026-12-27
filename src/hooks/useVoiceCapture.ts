import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function normalizeAudioMime(raw: string): 'audio/webm' | 'audio/mp4' | 'audio/mpeg' | 'audio/wav' | 'audio/ogg' {
  const clean = raw.split(';')[0]?.trim().toLowerCase() || '';
  if (clean === 'audio/mp4' || clean === 'audio/m4a') return 'audio/mp4';
  if (clean === 'audio/mpeg' || clean === 'audio/mp3') return 'audio/mpeg';
  if (clean === 'audio/wav') return 'audio/wav';
  if (clean === 'audio/ogg') return 'audio/ogg';
  return 'audio/webm';
}

export interface UseVoiceCaptureOptions {
  onTranscript: (text: string) => void;
}

export function useVoiceCapture({ onTranscript }: UseVoiceCaptureOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const hasWebSpeech = Boolean(getSpeechRecognitionCtor());
  const hasMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const supported = hasWebSpeech || hasMediaRecorder;

  const stopMediaTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop error if already inactive
    }
    recognitionRef.current = null;

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopMediaTracks();
      }
    } else {
      stopMediaTracks();
    }
    setIsListening(false);
  }, [stopMediaTracks]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      stopMediaTracks();
    };
  }, [stopMediaTracks]);

  const startListening = useCallback(async () => {
    setVoiceError(null);
    if (!supported) {
      setVoiceError('Microphone voice entry is not supported in this browser.');
      return;
    }

    if (isListening) {
      stopListening();
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.lang = 'en-IN';
        rec.continuous = false;
        rec.interimResults = true;
        let finalBuffer = '';

        rec.onresult = (ev) => {
          let interim = '';
          for (let i = 0; i < ev.results.length; i += 1) {
            const res = ev.results[i];
            const phrase = res[0]?.transcript || '';
            if (res.isFinal) {
              finalBuffer = `${finalBuffer} ${phrase}`.trim();
            } else {
              interim = `${interim} ${phrase}`.trim();
            }
          }
          const combined = `${finalBuffer} ${interim}`.trim();
          if (combined) {
            onTranscriptRef.current(combined);
          }
        };

        rec.onerror = (ev) => {
          const code = ev.error || 'audio-capture';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setVoiceError('Microphone permission was denied. Allow mic access in browser settings.');
          } else if (code !== 'aborted' && code !== 'no-speech') {
            setVoiceError(`Speech capture error (${code}).`);
          }
          setIsListening(false);
        };

        rec.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognitionRef.current = rec;
        setIsListening(true);
        rec.start();
        return;
      } catch {
        // Fall through to MediaRecorder + /api/transcribe-audio
      }
    }

    if (!hasMediaRecorder) {
      setVoiceError('No compatible speech recognition engine found.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopMediaTracks();
        setIsListening(false);
        const rawChunks = audioChunksRef.current;
        audioChunksRef.current = [];
        if (rawChunks.length === 0) return;

        const blob = new Blob(rawChunks, { type: recorder.mimeType || 'audio/webm' });
        const fbUser = auth.currentUser;
        if (!fbUser) {
          setVoiceError('Sign in with Google to transcribe recorded audio.');
          return;
        }

        setIsTranscribing(true);
        try {
          const idToken = await fbUser.getIdToken();
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('/api/transcribe-audio', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              audioBase64,
              mimeType: normalizeAudioMime(blob.type),
            }),
          });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (!res.ok || !data.transcript) {
            setVoiceError(data.error || 'Could not transcribe audio recording.');
            return;
          }
          onTranscriptRef.current(data.transcript);
        } catch {
          setVoiceError('Audio transcription failed — please type your entry.');
        } finally {
          setIsTranscribing(false);
        }
      };

      setIsListening(true);
      recorder.start();
    } catch {
      stopMediaTracks();
      setIsListening(false);
      setVoiceError('Microphone access was blocked or unavailable on this device.');
    }
  }, [hasMediaRecorder, isListening, stopListening, stopMediaTracks, supported]);

  return {
    supported,
    isListening,
    isTranscribing,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    startListening,
    stopListening,
  };
}
