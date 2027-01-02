import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces/index.css';
import '@fontsource-variable/dm-sans/index.css';
import '@fontsource/noto-sans-symbols-2/400.css';
import './styles.css';
import './theme-midnight.css';
import './theme-supermoves.css';
import './theme-board.css';
import './theme-motion.css';
import './theme-win.css';
import './theme-draw.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
