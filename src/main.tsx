import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { installDevModeConsoleApi } from './editor/editorDevMode';
import './index.css';

// Installed at startup rather than when the editor mounts, so `dr3Editor.dev(true)` works from
// the console at any point, including before a chart is open.
installDevModeConsoleApi();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
