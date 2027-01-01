import { useEffect, useState } from 'react';
import { applyAction, createAuction, initialState, UNDOABLE } from './lib/auction.js';
import ImportScreen from './components/ImportScreen.jsx';
import AuctionScreen from './components/AuctionScreen.jsx';
import ResultsScreen from './components/ResultsScreen.jsx';
import { ConfirmDialog } from './components/Modal.jsx';
import { usePublisher } from './lib/live.js';

const STORAGE_KEY = 'apl-auction-2026';
const MAX_HISTORY = 500;

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.state?.phase) return { state: saved.state, history: saved.history || [] };
  } catch { /* ignore broken save */ }
  return { state: initialState(), history: [] };
}

export default function App({ creds = null, onLogout }) {
  const [{ state, history }, setStore] = useState(loadSaved);
  const [message, setMessage] = useState(null); // { text, kind: 'error' | 'ok' }
  const [askReset, setAskReset] = useState(false);
  // What the auctioneer has picked but not sold yet (team + price), shown to viewers.
  const [preview, setPreview] = useState(null);
  // Send every change to the live viewer page (only when logged in as admin).
  const liveStatus = usePublisher(creds, state, preview);

  // Save progress after every change.
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, history }));
  }, [state, history]);

  // Auto-hide messages.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), message.kind === 'error' ? 5000 : 2500);
    return () => clearTimeout(t);
  }, [message]);

  const dispatch = (action) => {
    const { state: next, error } = applyAction(state, action);
    if (error) {
      setMessage({ text: error, kind: 'error' });
      return false;
    }
    setStore({
      state: next,
      history: UNDOABLE.has(action.type) ? [...history, state].slice(-MAX_HISTORY) : history,
    });
    setMessage(null);
    return true;
  };

  const undo = () => {
    if (!history.length) {
      setMessage({ text: 'Nothing to undo.', kind: 'error' });
      return;
    }
    const prev = history[history.length - 1];
    setStore({ state: prev, history: history.slice(0, -1) });
    setMessage({ text: `Undone: ${state.lastAction || 'last action'}`, kind: 'ok' });
  };

  const start = (data) => {
    setStore({ state: createAuction(data), history: [] });
  };

  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setStore({ state: initialState(), history: [] });
    setAskReset(false);
  };

  return (
    <div className="min-h-dvh">
      {state.phase === 'import' && <ImportScreen onStart={start} />}
      {state.phase === 'auction' && (
        <AuctionScreen
          state={state}
          dispatch={dispatch}
          undo={undo}
          canUndo={history.length > 0}
          onReset={() => setAskReset(true)}
          onPreview={setPreview}
          liveStatus={liveStatus}
          onLogout={onLogout}
        />
      )}
      {state.phase === 'results' && (
        <ResultsScreen state={state} dispatch={dispatch} undo={undo} canUndo={history.length > 0} onReset={() => setAskReset(true)} />
      )}

      {message && (
        <div
          className={`fixed inset-x-4 bottom-5 z-[60] mx-auto max-w-xl rounded-2xl px-5 py-4 text-center text-lg font-semibold text-white shadow-2xl sm:text-xl ${
            message.kind === 'error' ? 'bg-lose' : 'bg-navy'
          }`}
          role="alert"
        >
          {message.text}
        </div>
      )}

      {askReset && (
        <ConfirmDialog
          title="Reset auction?"
          danger
          confirmText="YES, RESET"
          onCancel={() => setAskReset(false)}
          onConfirm={reset}
        >
          This deletes every sale and the saved progress. Teams, rounds and the player list are kept. This cannot be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}
