import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store';
import App from './App';
import '@tylertech/forge/dist/forge-core.css';
import '@tylertech/forge/dist/forge-tokens.css';
import '@tylertech/forge/dist/forge.css';
import './forge';
import './globals.css';

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <Provider store={store}>
        <App />
      </Provider>
    </React.StrictMode>,
  );
}
