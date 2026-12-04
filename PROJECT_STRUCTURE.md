# CalicoChess

CalicoChess is a browser-based chess study application built with React, TypeScript, and Vite. Its chess rules are handled in the frontend, and the shared position graph, tags, and preferences are persisted in browser local storage.

## Project Structure

```
CalicoChess/
├── docs/
│   ├── adr/            # Architecture decision records
│   └── specs/          # Current product and data-model specifications
├── frontend/
│   ├── public/         # Static assets
│   └── src/
│       ├── components/ # Chessboard, move explorer, and tag UI
│       ├── contexts/   # Application state
│       └── utils/      # Browser-side state and chess helpers
└── .github/workflows/  # Frontend build and deployment
```

For the position graph and tag model, see [`docs/specs/data-model.md`](./docs/specs/data-model.md). For the rationale behind that model, see [`docs/adr/0001-shared-position-graph-and-tags.md`](./docs/adr/0001-shared-position-graph-and-tags.md).

## Development

```bash
cd frontend
npm install
npm run dev
```

The app is available at `http://localhost:5173/`.
