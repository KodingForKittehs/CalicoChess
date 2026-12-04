import React, { useRef, useState } from 'react';
import { Chessboard as ReactChessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { useAppState } from '../contexts/AppStateContext';
import { INITIAL_POSITION_FEN, INITIAL_POSITION_ID } from '../utils/appState';
import './Chessboard.css';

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
  const isDraggingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0, size: 0 });
  const currentPosition = state.positions[state.currentPositionId];
  const orientation = state.preferences.boardOrientation || 'white';
  const canUndo = moveHistory[moveHistory.length - 1]?.toPositionId === state.currentPositionId;

  function onDrop(args: { piece: unknown; sourceSquare: string; targetSquare: string | null }): boolean {
    if (!args.targetSquare || !currentPosition) return false;

    const game = new Chess(currentPosition.fen);
    let move;
    try {
      move = game.move({
        from: args.sourceSquare,
        to: args.targetSquare,
        promotion: 'q' // Always promote to queen for simplicity
      });
    } catch {
      return false;
    }
    if (!move) return false;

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
        <div className="editing-mode-indicator" style={{ color: currentTheme.foreground }}>
          ✏️ Shared graph - Make moves to add positions
        </div>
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
        <ReactChessboard 
          options={{
            position: currentPosition?.fen || INITIAL_POSITION_FEN,
            onPieceDrop: onDrop,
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
