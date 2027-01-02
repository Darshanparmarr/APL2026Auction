# APL Player Auction 2026

A simple one-screen auction tool for the auctioneer. Runs entirely in the browser — no backend. Progress is saved automatically in the browser (LocalStorage), so a refresh does not lose anything.

## Run it

```
npm install        # first time only
npm run dev        # then open the link shown (http://localhost:5173)
```

For the auction day you can also run `npm run build` and then `npm run preview`.

## Auction workflow

1. Open `/admin` and log in. The setup screen starts blank (**Load original APL list** fills in the built-in teams and players). **Reset auction** also clears the setup. To prepare an auction:
   - set the **number of teams** (2–100, or **Paste team list** to add names and mentors from Excel at once) and **number of rounds** (2–25, including the Captain Round), and type the team and mentor names;
   - set the **players in each round** (in steps of the team count: with 5 teams, 10 players means every team buys 2 in that round) or click **Add round**. A team buys at most 25 players in total;
   - set the **wallet** of every team and the **base price**, for all rounds together or for each round;
   - set the **auction name and year**, the **bid steps**, and **random player order** (shuffled within each round when the auction starts);
   - **rename any round**; the template and the rule book use your names;
   - click a player in the list to edit or delete, or use **Add player**;
   - click **Download template**: an Excel file with one row per player needed, rounds and teams already filled in;
   - fill in the players and click **Upload filled Excel**. The setup is saved in this browser.

   Then **START AUCTION**. Teams and rounds cannot be changed while an auction is running.
2. **NEXT PLAYER** → click the team that bought the player → set the **final price** with − / + (it starts at the round's base price, moves only in the rule steps and stops at the team's max bid; there is no typing) → **SOLD** → confirm.
   If nobody buys the player, click **UNSOLD**. Unsold players can be auctioned again from the results screen after the last round.
3. Before the first player of a round, and after each round, the side panel lists the rounds that are left: choose which one comes next (by default the next in order).
   When every player in the round is sold or unsold, click **NEXT ROUND**. After the last round click **FINISH AUCTION**.
4. On the results screen click **DOWNLOAD FINAL EXCEL**.

**UNDO** reverses the last action (sale, next player, next round), including purse and squad changes. Clicking a team card when no player is on stage (or the ⓘ icon at any time) shows that team's squad.

**Large auctions:** above 12 teams the team section becomes a table (switch between cards and table at any time), with search and sorting. Above 10 teams the control panel has a team search (type, then Enter to pick) and folds away teams that cannot buy the player. **Players** in the header lists every player with search and filters.

**Big screen:** open `/screen` on the projector laptop (or **Big screen** in the admin header). It shows the live feed, so the admin must be logged in and online.

**Another device:** log in at `/admin` there and press **RESUME HERE**. Close the admin page on the old device first. Undo starts fresh on the new device. If a browser holds a different auction from the live one, the page asks which to keep before it publishes anything.

## Player cards (viewer page)

Players, captains and mentors make their own image for WhatsApp: **Create my card** on the viewer page, or the direct link `/?card` for the group message. They find their name, add a photo, pick one of 10 designs and share it (status 1080 × 1920, profile photo 1080 × 1080). Photos are never uploaded.

Before an auction the names come from `src/lib/squads.js` (no prices); once an auction runs, from its sold players and mentors, with prices. The league name and season on the cards are the auction name and year from the setup; until the admin changes the name, they come from `LEAGUE` in `src/lib/cards/people.js`. Designs are in `src/lib/cards/designs.js`.

## Rules enforced

Teams and rounds as set by the admin (default 5 teams, 7 rounds) · wallet as set by the admin (default 10,000 points each) · 1 retained mentor + its purchased players · base price per round (default 500) ·
increments bid steps as set by the admin (default +100 below 2,000, +250 below 5,000, then +500) ·
Max bid = purse − base prices of the players still to buy after this one ·
a fixed number of players per round per team, one by default (teams that have bought their share of the round are greyed out).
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
