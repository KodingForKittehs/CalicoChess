# CalicoChess

CalicoChess is a browser-based chess repertoire application built with React, TypeScript, and Vite. Its chess rules are handled in the frontend, and repertoires and preferences are persisted in browser local storage.

## Project Structure

```
CalicoChess/
├── frontend/
│   ├── public/         # Static assets
│   └── src/
│       ├── components/ # Chessboard and repertoire UI
│       ├── contexts/   # Application state
│       └── utils/      # Browser-side state and chess helpers
└── .github/workflows/  # Frontend build and deployment
```

## Development

```bash
cd frontend
npm install
npm run dev
```

The app is available at `http://localhost:5173/`.
