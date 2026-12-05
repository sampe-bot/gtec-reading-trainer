import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/App';
import { requestPersistentStorage } from '@/lib/storagePersistence';
import '@/index.css';

void requestPersistentStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
