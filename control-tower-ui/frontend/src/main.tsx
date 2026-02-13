import { StrictMode } from 'react'
import * as ReactDOM from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// React 19 + Vite Interop Fix
const rootElement = document.getElementById('root');
if (rootElement) {
  // Try both named and default exports for robustness
  const createRoot = (ReactDOM as any).createRoot || (ReactDOM as any).default?.createRoot;
  if (createRoot) {
    createRoot(rootElement).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  } else {
    console.error('Failed to find createRoot in react-dom/client');
    // Fallback for manual check if needed
    rootElement.innerHTML = '<div style="padding: 20px; color: red;">Critical Error: createRoot not found</div>';
  }
}
