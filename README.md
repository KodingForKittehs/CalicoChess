![Calico Chess Logo](./CalicoChess_1024.png)

# Calico Chess
https://kodingforkittehs.github.io/CalicoChess/

Keeps the positions you like to play close by for easy study and review

## Features
- Shared position graph with moves connecting positions
- Tagging positions for organization
- Enter manual position evaluations and view calculated scores propagated through analyzed continuations
- Visual board interface for position review
- Positions, tags, and preferences are stored in the browser and can be exported/imported as app state
- After loading once while online, the app can be refreshed and used offline; the first visit and app updates require an internet connection

See [`docs/README.md`](./docs/README.md) for the current data-model spec and architecture decision records.

## See it in action

![Calico Chess showing a populated opening move tree](./docs/demo/calico-chess-demo-orange-tabby.png)

The screenshot uses the included sample opening database. To load it in the app,
open **Settings → Import Settings** and select
[`calico-chess-demo.json`](./docs/demo/calico-chess-demo.json). The individual
PGN files used to build the sample are also available in [`docs/demo`](./docs/demo).
The prepared state keeps their moves, removes the tags automatically created by
PGN import, and adds four curated tags—**Italian Game**, **Sicilian**,
**a6 Sicilian**, and **Train**—to selected positions. This is demo content, not
a built-in repertoire; import your own opening PGNs through **Settings → Import
PGN** to add your repertoire.

## Development

Run the browser application locally:
```bash
cd frontend
npm install
npm run dev
```

Run the frontend test suite:
```bash
cd frontend
npm run test:coverage -- --run
```

Build the static browser application with `cd frontend && npm run build`.
