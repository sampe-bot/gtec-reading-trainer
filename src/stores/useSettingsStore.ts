import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const SPEECH_RATES = [0.75, 1, 1.25] as const;
export type SpeechRate = (typeof SPEECH_RATES)[number];

interface SettingsState {
  shuffleChoices: boolean;
  speechRate: SpeechRate;
  setShuffleChoices: (value: boolean) => void;
  toggleShuffleChoices: () => void;
  setSpeechRate: (rate: SpeechRate) => void;
  cycleSpeechRate: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      shuffleChoices: true,
      speechRate: 1,
      setShuffleChoices: (value) => set({ shuffleChoices: value }),
      toggleShuffleChoices: () => set((state) => ({ shuffleChoices: !state.shuffleChoices })),
      setSpeechRate: (rate) => set({ speechRate: rate }),
      cycleSpeechRate: () =>
        set((state) => {
          const idx = SPEECH_RATES.indexOf(state.speechRate);
          const next = SPEECH_RATES[(idx + 1) % SPEECH_RATES.length] ?? 1;
          return { speechRate: next };
        }),
    }),
    {
      name: 'gtec-reading-settings-v1',
    }
  )
);
