import { Square, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSpeechSupported, speakEnglish, stopSpeech } from '@/lib/speech';
import { useSettingsStore } from '@/stores/useSettingsStore';

interface SpeechButtonProps {
  text: string;
  label?: string;
  showRateToggle?: boolean;
}

export function SpeechButton({
  text,
  label = 'Listen',
  showRateToggle = true,
}: SpeechButtonProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechRate = useSettingsStore((s) => s.speechRate);
  const cycleSpeechRate = useSettingsStore((s) => s.cycleSpeechRate);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [text]);

  if (!isSpeechSupported() || !text.trim()) {
    return null;
  }

  const handleToggle = () => {
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }

    const started = speakEnglish(text, {
      rate: speechRate,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
    if (started) {
      setIsSpeaking(true);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={isSpeaking}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
          isSpeaking
            ? 'border-sky-500 bg-sky-50 text-sky-900'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        {isSpeaking ? (
          <>
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </>
        )}
      </button>

      {showRateToggle && (
        <button
          type="button"
          onClick={cycleSpeechRate}
          aria-label={`Change speech speed (currently ${speechRate}x)`}
          title="Playback speed"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          {speechRate}x
        </button>
      )}
    </div>
  );
}
