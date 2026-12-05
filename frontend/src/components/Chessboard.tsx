import React, { useEffect, useRef, useState } from 'react';
import { Chessboard as ReactChessboard } from 'react-chessboard';
import { Chess, type Square } from 'chess.js';
import { useAppState } from '../contexts/AppStateContext';
import { INITIAL_POSITION_FEN, INITIAL_POSITION_ID } from '../utils/appState';
import './Chessboard.css';

function isSquare(square: string): square is Square {
  return /^[a-h][1-8]$/.test(square);
}

interface ChessboardProps {
  lightSquareColor?: string;
  darkSquareColor?: string;
  boardSize?: number;
  onBoardSizeChange?: (size: number) => void;
  trainingMode?: boolean;
  onTrainingMove?: (uci: string) => void;
}

const Chessboard: React.FC<ChessboardProps> = ({ 
  lightSquareColor = '#f0d9b5', 
  darkSquareColor = '#b58863',
  boardSize = 560,
  onBoardSizeChange,
  trainingMode = false,
  onTrainingMove
}) => {
  const { state, currentTheme, addMove, navigateToPosition, updateBoardOrientation } = useAppState();
  const [moveHistory, setMoveHistory] = useState<Array<{
    fromPositionId: string
    toPositionId: string
  }>>([]);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const isDraggingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0, size: 0 });
  const currentPosition = state.positions[state.currentPositionId];
  const orientation = state.preferences.boardOrientation || 'white';
  const sideToMove = new Chess(currentPosition?.fen || INITIAL_POSITION_FEN).turn() === 'w'
    ? 'White'
    : 'Black';
  const canUndo = moveHistory[moveHistory.length - 1]?.toPositionId === state.currentPositionId;

  useEffect(() => {
    setSelectedSquare(null);
  }, [state.currentPositionId]);

  function makeMove(sourceSquare: string, targetSquare: string): boolean {
    if (!currentPosition) return false;
    const game = new Chess(currentPosition.fen);
    let move;
    try {
      move = game.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: 'q' // Always promote to queen for simplicity
      });
    } catch {
      return false;
    }
    if (!move) return false;

    setSelectedSquare(null);
    if (trainingMode) {
      onTrainingMove?.(`${move.from}${move.to}${move.promotion || ''}`);
      return false;
    }

    const targetPositionId = addMove(
      state.currentPositionId,
      game.fen(),
      move.san,
      `${move.from}${move.to}${move.promotion || ''}`
    );
    setMoveHistory(prev => [
      ...prev,
      { fromPositionId: state.currentPositionId, toPositionId: targetPositionId }
    ]);
    navigateToPosition(targetPositionId);

    return true;
  }

  function onDrop(args: { piece: unknown; sourceSquare: string; targetSquare: string | null }): boolean {
    setSelectedSquare(null);
    if (!args.targetSquare) return false;
    return makeMove(args.sourceSquare, args.targetSquare);
  }

  function onSquareClick(square: string, pieceType: string | null) {
    if (!isSquare(square) || !currentPosition) return;
    const clickedSquare = square;

    if (selectedSquare === clickedSquare) {
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare) {
      const game = new Chess(currentPosition.fen);
      const isLegalDestination = game
        .moves({ square: selectedSquare, verbose: true })
        .some(move => move.to === clickedSquare);
      if (isLegalDestination) {
        makeMove(selectedSquare, clickedSquare);
        return;
      }

      if (pieceType?.[0] === game.turn()) {
        setSelectedSquare(clickedSquare);
      }
      return;
    }

    if (pieceType && pieceType[0] === new Chess(currentPosition.fen).turn()) {
      setSelectedSquare(clickedSquare);
    }
  }

  const squareStyles: Record<string, React.CSSProperties> = {};
  if (selectedSquare && currentPosition) {
    squareStyles[selectedSquare] = { backgroundColor: 'rgba(255, 215, 0, 0.55)' };
    const game = new Chess(currentPosition.fen);
    for (const move of game.moves({ square: selectedSquare, verbose: true })) {
      squareStyles[move.to] = move.captured
        ? { boxShadow: 'inset 0 0 0 4px rgba(0, 0, 0, 0.3)' }
        : { backgroundImage: 'radial-gradient(rgba(0, 0, 0, 0.25) 18%, transparent 20%)' };
    }
  }

  function handleReset() {
    setMoveHistory([]);
    navigateToPosition(INITIAL_POSITION_ID);
  }

  function handleUndo() {
    if (!canUndo) return;
    const previousPositionId = moveHistory[moveHistory.length - 1].fromPositionId;
    setMoveHistory(prev => prev.slice(0, -1));
    navigateToPosition(previousPositionId);
  }

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    isDraggingRef.current = true;
    startPosRef.current = {
      x: e.clientX,
      y: e.clientY,
      size: boardSize
    };

    const handleMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;

      const deltaX = e.clientX - startPosRef.current.x;
      const deltaY = e.clientY - startPosRef.current.y;
      const delta = Math.max(deltaX, deltaY);
      const newSize = Math.max(320, Math.min(800, startPosRef.current.size + delta));
      
      onBoardSizeChange?.(newSize);
    };

    const handleEnd = () => {
      isDraggingRef.current = false;
      document.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseup', handleEnd);
    };

    document.addEventListener('mousemove', handleMove);
    document.addEventListener('mouseup', handleEnd);
  };

  return (
    <div 
      className="chessboard-container" 
      style={{ 
        backgroundColor: currentTheme.cardBackground 
      }}
    >
      {!trainingMode && <div className="editing-mode-controls">
        <div className="editing-mode-buttons">
          <button
            className="edit-button"
            onClick={handleUndo}
            disabled={!canUndo}
            style={{
              backgroundColor: currentTheme.accent,
              color: '#ffffff',
              opacity: canUndo ? 1 : 0.5
            }}
            title="Undo last move"
          >
            ↶ Undo
          </button>
          <button
            className="edit-button"
            onClick={handleReset}
            style={{
              backgroundColor: currentTheme.accent,
              color: '#ffffff'
            }}
            title="Reset to starting position"
          >
            ⟲ Reset
          </button>
          <button
            className="edit-button flip-board-button"
            onClick={() => {
              const next = orientation === 'white' ? 'black' : 'white'
              updateBoardOrientation(next)
            }}
            title="Flip board"
            style={{
              backgroundColor: currentTheme.accent,
              color: '#ffffff'
            }}
          >
            ⇅ Flip
          </button>
        </div>
      </div>}
      <div className="resizable-wrapper">
        <div className={`turn-indicator ${sideToMove.toLowerCase()}`} role="status" aria-live="polite">
          <span className="turn-indicator-dot" aria-hidden="true" />
          {sideToMove} to move
        </div>
        <ReactChessboard 
          options={{
            position: currentPosition?.fen || INITIAL_POSITION_FEN,
            onPieceDrop: onDrop,
            onSquareClick: ({ piece, square }) => onSquareClick(square, piece?.pieceType || null),
            squareStyles,
            boardOrientation: orientation,
            boardStyle: { 
              width: `${boardSize}px`,
              height: `${boardSize}px`
            },
            darkSquareStyle: { backgroundColor: darkSquareColor },
            lightSquareStyle: { backgroundColor: lightSquareColor }
          }}
        />
        {!state.preferences.lockWindowResizing && (
          <div 
            className="resize-handle"
            onMouseDown={handleResizeStart}
            title="Drag to resize"
          />
        )}
      </div>
    </div>
  );
};

export default Chessboard;
