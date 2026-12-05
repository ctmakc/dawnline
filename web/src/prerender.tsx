// all100 05.12: server render of the first paint, injected into #root at build time,
// so search and AI crawlers see the headline, copy and method without running JavaScript.
// The browser still mounts with createRoot, which replaces this markup.
import { renderToString } from 'react-dom/server';
import App from './App';

export function render(): string {
  return renderToString(<App />);
}
