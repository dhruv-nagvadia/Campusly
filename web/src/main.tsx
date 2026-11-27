import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/design/global.css';
import { App } from './App';
import { loadPersistedState, persistStore } from '@/app/persist';
import { createAppStore } from '@/app/store';

const store = createAppStore(loadPersistedState());
persistStore(store);

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
);
