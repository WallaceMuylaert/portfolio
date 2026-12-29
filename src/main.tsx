import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './admin.css';
import { comeca } from './lib/carga';

comeca();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
