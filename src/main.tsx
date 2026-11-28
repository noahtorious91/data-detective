import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// No StrictMode: the PixiJS and xterm instances own real DOM/WebGL resources and
// double-mounting them in development causes flicker without catching real bugs.
createRoot(document.getElementById('root')!).render(<App />);

// Dev-only handle for debugging and scripted playtests from the console.
if (import.meta.env.DEV) {
  void import('./engine/store').then(({ useGame }) => ((window as unknown as { __game: unknown }).__game = useGame));
}
