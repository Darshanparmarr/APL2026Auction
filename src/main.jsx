import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import BigScreen from './components/BigScreen.jsx';
import ViewerScreen from './components/ViewerScreen.jsx';
import { forgetLogin, savedLogin } from './lib/live.js';

// /admin → auctioneer (login), /screen → projector, everything else → live viewer page.
const page = window.location.pathname.replace(/\/+$/, '').toLowerCase();

function Admin() {
  const [creds, setCreds] = useState(savedLogin);
  const [offline, setOffline] = useState(false);
  if (!creds && !offline) return <LoginScreen onLogin={setCreds} onOffline={() => setOffline(true)} />;
  const logout = () => { forgetLogin(); setCreds(null); setOffline(false); };
  return <App creds={creds} onLogout={logout} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {page === '/admin' ? <Admin /> : page === '/screen' ? <BigScreen /> : <ViewerScreen />}
  </StrictMode>,
);
