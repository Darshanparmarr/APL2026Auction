# APL Player Auction 2026

A simple one-screen auction tool for the auctioneer. Runs entirely in the browser — no backend. Progress is saved automatically in the browser (LocalStorage), so a refresh does not lose anything.

## Run it

```
npm install        # first time only
npm run dev        # then open the link shown (http://localhost:5173)
```

For the auction day you can also run `npm run build` and then `npm run preview`.

## Auction workflow

1. Open `/admin` and log in. The setup screen starts with the built-in APL list. To run a different auction:
   - set the **number of teams** (2–12) and **number of rounds** (2–15, including the Captain Round), and type the team and mentor names;
   - click **Download template**: an Excel file with one row per player needed (teams × rounds), rounds and teams already filled in;
   - fill in the players and click **Upload filled Excel**. The setup is saved in this browser.

   Then **START AUCTION**. Teams and rounds cannot be changed while an auction is running.
2. **NEXT PLAYER** → click the team that bought the player → set the **final price** with − / + (it starts at 500, moves only in the rule steps and stops at the team's max bid; there is no typing) → **SOLD** → confirm.
   There is no UNSOLD button: every player must be sold, and each team buys exactly one player per round. The last player of a round goes to the only team still allowed, at a fixed **1,000** (double the base price) — just press SOLD.
3. When every player in the round is sold, click **NEXT ROUND**. After the last round click **FINISH AUCTION**.
4. On the results screen click **DOWNLOAD FINAL EXCEL**.

**UNDO** reverses the last action (sale, next player, next round), including purse and squad changes. Clicking a team card when no player is on stage (or the ⓘ icon at any time) shows that team's squad.

## Rules enforced

Teams and rounds as set by the admin (default 5 teams, 7 rounds) · 10,000 points each · 1 retained mentor + 1 purchased player per round · base price 500 ·
increments +100 (500–1,900), +250 (2,000–4,750), +500 (5,000+) ·
Max bid = purse − (slots left after this purchase × 500) ·
one player per round per team (teams that already bought in this round are greyed out).
The final price must be a valid step on the ladder and within the team's max bid.

## Excel format

The importer reads column headers (case-insensitive, any order, header row can be below a title):

| Data | Recognised header words |
|---|---|
| Player name | `Player`, `Player Name`, `Name` |
| Category | `Category`, `Role`, `Type` |
| Follow-up | anything containing `Follow` |
| Round | anything containing `Round` (values like `Captain`, `1`, `R2`, `Round 3`) |
| Team | anything containing `Team` |
| Mentor | anything containing `Mentor` or `Retain` |

Supported layouts: a players sheet plus a teams sheet (`Team Name` + `Mentor`), or a single sheet where mentors have category `Mentor` and a `Team` value. Rounds can also come from sheet names (`Round 1` …) or from section rows like `ROUND 2`.
`sample/Sample APL Data 2026.xlsx` shows the expected layout (regenerate with `node scripts/make-sample.js`).

## Tests

`npm test` checks the bid ladder, reserve/max-bid rule, full-squad block, a complete 35-player auction, undo, re-auction and the Excel export.
