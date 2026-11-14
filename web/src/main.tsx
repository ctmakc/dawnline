import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/jost/300.css';
import '@fontsource/jost/400.css';
import '@fontsource/jost/500.css';
import '@fontsource/space-mono/400.css';
import '@fontsource/space-mono/700.css';
import './styles.css';
import App from './App';

declare global {
  namespace JSX {
    interface IntrinsicElements { 'mmix-review-entry': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> }
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
