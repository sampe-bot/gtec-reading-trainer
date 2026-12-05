import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsState {
  shuffleChoices: boolean;
  setShuffleChoices: (value: boolean) => void;
  toggleShuffleChoices: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      shuffleChoices: true,
      setShuffleChoices: (value) => set({ shuffleChoices: value }),
      toggleShuffleChoices: () => set((state) => ({ shuffleChoices: !state.shuffleChoices })),
    }),
    {
      name: 'gtec-reading-settings-v1',
    }
  )
);
