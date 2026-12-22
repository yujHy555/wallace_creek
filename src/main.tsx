import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// StrictMode intentionally omitted around the WebGL2 root so Vite dev reloads do not
// allocate and immediately destroy two full Babylon Engine/Shadow/HDR pipelines back-to-back,
// which can trigger NVIDIA driver (nvlddmkm) TDR resets during rapid HMR sessions.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
