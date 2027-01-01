import { useEffect, useRef, useState } from 'react';
import { applyAction, createAuction, initialState, titleOf, UNDOABLE } from './lib/auction.js';
import ImportScreen from './components/ImportScreen.jsx';
import AuctionScreen from './components/AuctionScreen.jsx';
import ResultsScreen from './components/ResultsScreen.jsx';
import { ConfirmDialog, Modal } from './components/Modal.jsx';
import { packHistory, unpackHistory } from './lib/history.js';
import { saveSetup } from './lib/setup.js';
import { usePublisher } from './lib/live.js';
import { compareWithLive, fetchFeed } from './lib/sync.js';

const STORAGE_KEY = 'apl-auction-2026';
const MAX_HISTORY = 500;

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.state?.phase) return { state: saved.state, history: unpackHistory(saved.state, saved.history), savedAt: saved.savedAt || 0 };
  } catch { /* ignore broken save */ }
  return { state: initialState(), history: [], savedAt: 0 };
}

/** Large auctions can outgrow the browser's storage: then keep fewer undo steps, never lose the auction. */
function save({ state, history, savedAt }) {
  const steps = packHistory(state, history);
  for (const keep of [MAX_HISTORY, 50, 10, 0]) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, history: keep ? steps.slice(-keep) : [], savedAt }));
      return;
    } catch { /* too big: try with less history */ }
  }
}

export default function App({ creds = null, onLogout }) {
  const [store, setStoreRaw] = useState(loadSaved);
  const { state, history } = store;
  const setStore = (next) => setStoreRaw({ savedAt: Date.now(), ...next });
  const [message, setMessage] = useState(null); // { text, kind: 'error' | 'ok' }
  const [askReset, setAskReset] = useState(false);
  // What the auctioneer has picked but not sold yet (team + price), shown to viewers.
  const [preview, setPreview] = useState(null);

  // Before publishing, compare this browser with the live auction, so that logging in on another
  // device (or opening an old browser) never overwrites it.
  const [sync, setSync] = useState('checking'); // checking | waiting (no connection) | ok | choose
  const [feed, setFeed] = useState(null); // the other auction found on the server
  const [cleared, setCleared] = useState(false); // RESET pressed here: viewers must see it
  const latest = useRef(null);
  const startedHere = useRef(false);
  latest.current = store;
  useEffect(() => {
    if (!creds) return;
    let stop = false;
    let timer;
    const check = async () => {
      try {
        const found = await fetchFeed();
        if (stop) return;
        const { state: local, savedAt } = latest.current;
        const result = compareWithLive({ local, savedAt, feed: found, startedHere: startedHere.current });
        setFeed(result === 'ok' ? null : found);
        setSync(result === 'choose' ? 'choose' : 'ok');
      } catch {
        if (stop) return;
        setSync('waiting');
        timer = setTimeout(check, 3000);
      }
    };
    check();
    return () => { stop = true; clearTimeout(timer); };
  }, [creds]);

  // Send every change to the live viewer page (only when logged in as admin).
  const publishing = sync === 'ok' && (state.phase !== 'import' || cleared);
  const published = usePublisher(publishing ? creds : null, state, preview);
  const liveStatus = !creds || publishing ? published : sync === 'waiting' ? 'error' : 'sending';
  const live = feed?.state?.phase && feed.state.phase !== 'import' ? feed.state : null;

  const resume = () => {
    setStore({ state: live, history: [], savedAt: feed.at || Date.now() });
    setFeed(null);
    setSync('ok');
  };
  const keepLocal = () => { setFeed(null); setSync('ok'); };

  // Save progress after every change.
  useEffect(() => {
    save(store);
  }, [store]);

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
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    startedHere.current = true;
    setStore({ state: { ...createAuction(data), id }, history: [] });
    if (sync === 'ok') setFeed(null);
  };

  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    saveSetup(null); // the next auction starts with a blank setup
    setStore({ state: initialState(), history: [] });
    setAskReset(false);
    startedHere.current = false;
    if (sync === 'ok') setCleared(true);
  };

  return (
    <div className="min-h-dvh">
      {state.phase === 'import' && <ImportScreen onStart={start} live={live} onResume={resume} />}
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

      {sync === 'choose' && state.phase !== 'import' && (
        <ChooseAuction local={state} live={live} onLocal={keepLocal} onLive={resume} onLogout={onLogout} />
      )}

      {askReset && (
        <ConfirmDialog
          title="Reset auction?"
          danger
          confirmText="YES, RESET"
          onCancel={() => setAskReset(false)}
          onConfirm={reset}
        >
          This deletes everything: all sales, teams, rounds, prices and players. The next auction starts blank. Download the final Excel first if you need it. This cannot be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}

/** This browser and the live page do not have the same auction: nothing is published until the admin picks. */
function ChooseAuction({ local, live, onLocal, onLive, onLogout }) {
  const about = (s) => `${titleOf(s).full}, ${s.players.filter((p) => p.status === 'sold').length} of ${s.players.length} players sold`;
  const button = 'font-display min-h-14 w-full rounded-xl px-4 text-lg font-bold';
  return (
    <Modal title={live ? 'Which auction is correct?' : 'Show this auction to viewers?'} onClose={() => {}} closable={false}>
      <div className="space-y-3 text-lg text-navy2">
        <p><b>In this browser:</b> {about(local)}</p>
        {live && <p><b>Live for viewers:</b> {about(live)}</p>}
        {live
          ? <p className="text-muted">The one you do not choose is lost.</p>
          : <p className="text-muted">This auction is saved in this browser but viewers cannot see it. For a practice auction, log out.</p>}
      </div>
      <div className="mt-6 space-y-3">
        {live && <button onClick={onLive} className={`${button} bg-navy text-white hover:bg-navy2`}>Continue the live auction</button>}
        <button onClick={onLocal} className={`${button} border-2 border-line text-navy hover:bg-paper`}>
          {live ? 'Use the auction in this browser' : 'Yes, show it to viewers'}
        </button>
        <button onClick={onLogout} className={`${button} text-muted hover:bg-paper`}>Log out, change nothing</button>
      </div>
    </Modal>
  );
}
