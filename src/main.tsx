import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/dotgothic16';
import '@fontsource/luckiest-guy';
import App from './App.tsx';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
