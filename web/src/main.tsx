import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import '@fontsource/jost/300.css';
import '@fontsource/jost/400.css';
import '@fontsource/jost/500.css';
import '@fontsource/space-mono/400.css';
import '@fontsource/space-mono/700.css';
import './styles.css';
import App from './App';

const root = document.getElementById('root')!;
const app = <StrictMode><App /></StrictMode>;
// all100 05.12: the build pre-renders the first paint into #root; hydrate keeps those nodes (the map image stays the LCP element)
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
