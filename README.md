# Token Radar — radar-3

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Myvemom/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Myvemom/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's [“Build the best token launch radar”](https://make.fun/bounty/token-radar-01) bounty
(slug `token-radar-01`). Free entry; $1,325 in prizes.

## What it is

Every protocol in the DefiLlama snapshot (as of 2026-11-14) that **records no
token** is ranked by what its token would be worth if the protocol launched one
today. The board covers the whole 40-protocol watchlist plus every rankable
pre-token protocol below the $50M floor — 226 rows. Live-token protocols are
shown apart, with the market's own values, never mixed into the ranked board.

## The model (radar-3)

```
implied = TVL × category multiple × growth × maturity
```

- **Category multiple**: the median market-cap/TVL of live-token protocols in
  the *same category* that are themselves at least the $50M watchlist floor in
  size, shrunk toward the overall median (0.186) with 5 pseudo-observations,
  clamped to ×0.05–×1.50. Computed from the snapshot at run time — no hardcoded
  names, no hardcoded multiples. A lending protocol is priced the way lending
  protocols trade; a bridge the way bridges trade. A peer below the floor is
  not evidence: one $12M protocol trading at 2.97× its TVL says nothing about
  how a $2.7B protocol's token would trade, and one peer, however big, is an
  anecdote rather than a market — so a category with fewer than two peers at
  or above the floor falls back to the overall median.
- **Growth**: the 7-day TVL change, clamped to −60%…+120%, at half weight.
- **Maturity**: ×0.70 for a brand-new protocol rising to ×1.20 after four
  years tracked with no token (unknown age counts as one year).

Each row carries a seven-step farm plan derived from its own category, chains,
TVL and age, with the cost and time of every step.

## The dashboard

`dashboard/` is a static page (no framework, no network): a sortable,
filterable board, a detail view per protocol with the model's arithmetic shown
in full, the live-token view, and the calibration table the multiples come
from. Hash routing: `#tab=pre|live`, `#q=text`, `#cat=Category`,
`#watchlist=1`, `#sort=key`, `#detail=<slug>`.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Reads the snapshot, writes `board.json` and `data.js`, copies `dashboard/` and
`screenshots/`, and writes `dossier.json`. Run it twice: the output is
byte-identical.

## Files

- `main.ts` — entrypoint: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the radar-3 model, the board builder, the farm plans.
- `vendor/makefun-board.ts` — make.fun's dossier library, unchanged.
- `dashboard/` — `index.html`, `app.css`, `app.js` (the page).
- `screenshots/` — the board, a detail view, a filtered view.

Implied value is this entry's own claim, never a prediction that a token will
launch, or when. Data: DefiLlama public protocol data, snapshot 2026-11-14.
