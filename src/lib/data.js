// The auction data is built into the website: sample/Sample APL Data 2026.xlsx.
// To change players or teams: edit that Excel file, save it, then push / redeploy.
import { useEffect, useState } from 'react';
import dataUrl from '../../sample/Sample APL Data 2026.xlsx?url';
import { parseWorkbook } from './excel.js';
import { ROUND_ORDER } from './auction.js';

let cache = null;

export function loadAuctionData() {
  cache ||= fetch(dataUrl)
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load the player list (${r.status}).`);
      return r.arrayBuffer();
    })
    .then((buf) => parseWorkbook(buf));
  return cache;
}

/** { data, error } — data = { teams, players, warnings } from the built-in Excel file. */
export function useAuctionData() {
  const [result, setResult] = useState({ data: null, error: '' });
  useEffect(() => {
    let alive = true;
    loadAuctionData()
      .then((data) => alive && setResult({ data, error: '' }))
      .catch((e) => alive && setResult({ data: null, error: e.message || 'Could not load the player list.' }));
    return () => { alive = false; };
  }, []);
  return result;
}

/** Rounds in auction order, followed by any extra rounds found in the data. */
export function roundsOf(players) {
  return [...ROUND_ORDER, ...new Set(players.map((p) => p.round).filter((r) => r && !ROUND_ORDER.includes(r)))];
}
