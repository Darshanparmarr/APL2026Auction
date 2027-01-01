// Default auction data, built into the website: sample/Sample APL Data 2026.xlsx.
// The admin can change teams and rounds and upload another list on the setup screen (see setup.js).
import { useEffect, useState } from 'react';
import dataUrl from '../../sample/Sample APL Data 2026.xlsx?url';
import { parseWorkbook } from './excel.js';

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
