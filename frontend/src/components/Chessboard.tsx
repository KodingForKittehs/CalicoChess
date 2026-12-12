import React, { useEffect, useRef, useState } from 'react';
import { Chessboard as ReactChessboard } from 'react-chessboard';
import { Chess, type Square } from 'chess.js';
import { useAppState } from '../contexts/AppStateContext';
import { INITIAL_POSITION_FEN, INITIAL_POSITION_ID } from '../utils/appState';
import { playMoveSound } from '../utils/moveSound';
import './Chessboard.css';

function isSquare(square: string): square is Square {
  return /^[a-h][1-8]$/.test(square);
}

interface MoveSelectionChoice {
  positionId: string
  move: string
  sourcePositionId: string
  targetPositionId: string
}

interface MoveSelection {
  title: string
  message: string
  choices: MoveSelectionChoice[]
}

interface ChessboardProps {
  lightSquareColor?: string;
  darkSquareColor?: string;
  boardSize?: number;
  onBoardSizeChange?: (size: number) => void;
  trainingMode?: boolean;
  lastMoveUci?: string;
  onTrainingMove?: (uci: string) => void;
}

const Chessboard: React.FC<ChessboardProps> = ({ 
  lightSquareColor = '#f0d9b5', 
  darkSquareColor = '#b58863',
  boardSize = 560,
  onBoardSizeChange,
  trainingMode = false,
  lastMoveUci,
  onTrainingMove
}) => {
  const { state, currentTheme, addMove, navigateToPosition, updateBoardOrientation } = useAppState();
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [moveSelection, setMoveSelection] = useState<MoveSelection | null>(null);
  const [selectedMoveIndex, setSelectedMoveIndex] = useState(0);
  const isDraggingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0, size: 0 });
  const currentPosition = state.positions[state.currentPositionId];
  const [trainingFen, setTrainingFen] = useState(
    currentPosition?.fen || INITIAL_POSITION_FEN
  );
  const [previousPosition, setPreviousPosition] = useState({
    id: state.currentPositionId,
    fen: currentPosition?.fen
  });
  if (
    previousPosition.id !== state.currentPositionId ||
    previousPosition.fen !== currentPosition?.fen
  ) {
    setPreviousPosition({ id: state.currentPositionId, fen: currentPosition?.fen });
    setSelectedSquare(null);
    setTrainingFen(currentPosition?.fen || INITIAL_POSITION_FEN);
  }
  const sideToMove = new Chess(currentPosition?.fen || INITIAL_POSITION_FEN).turn() === 'w'
    ? 'White'
    : 'Black';
  const orientation = trainingMode && sideToMove === 'Black'
    ? 'black'
    : state.preferences.boardOrientation || 'white';
  const incomingMoves = Object.values(state.positions).flatMap(sourcePosition =>
    sourcePosition.moves
      .filter(move => move.targetPositionId === state.currentPositionId)
      .map(move => ({ sourcePositionId: sourcePosition.id, move }))
  );
  const outgoingMoves = currentPosition?.moves || [];

  function makeMove(sourceSquare: string, targetSquare: string): boolean {
    if (!currentPosition) return false;
    const game = new Chess(trainingMode ? trainingFen : currentPosition.fen);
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

    playMoveSound(Boolean(move.captured));
    setSelectedSquare(null);
    if (trainingMode) {
      setTrainingFen(game.fen());
      onTrainingMove?.(`${move.from}${move.to}${move.promotion || ''}`);
      return true;
    }

    const targetPositionId = addMove(
      state.currentPositionId,
      game.fen(),
      move.san,
      `${move.from}${move.to}${move.promotion || ''}`
    );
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
      const game = new Chess(trainingMode ? trainingFen : currentPosition.fen);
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
  if (lastMoveUci && isSquare(lastMoveUci.slice(0, 2)) && isSquare(lastMoveUci.slice(2, 4))) {
    const lastMoveStyle = { backgroundColor: 'rgba(255, 215, 0, 0.45)' };
    squareStyles[lastMoveUci.slice(0, 2)] = lastMoveStyle;
    squareStyles[lastMoveUci.slice(2, 4)] = lastMoveStyle;
  }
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
    navigateToPosition(INITIAL_POSITION_ID);
  }

  function playSoundForMove(sourcePositionId: string, targetPositionId: string) {
    const move = state.positions[sourcePositionId]?.moves.find(
      candidate => candidate.targetPositionId === targetPositionId
    );
    if (move) playMoveSound(move.san.includes('x'));
  }

  function openMoveSelection(
    choices: MoveSelectionChoice[],
    title: string,
    message: string,
    playSound = false
  ) {
    if (choices.length === 1) {
      if (playSound) {
        playSoundForMove(choices[0].sourcePositionId, choices[0].targetPositionId);
      }
      navigateToPosition(choices[0].positionId);
    } else if (choices.length > 1) {
      setSelectedMoveIndex(0);
      setMoveSelection({ title, message, choices });
    }
  }

  function handleBack() {
    openMoveSelection(
      incomingMoves.map(({ sourcePositionId, move }) => ({
        positionId: sourcePositionId,
        move: move.san,
        sourcePositionId,
        targetPositionId: state.currentPositionId
      })),
      'Choose a previous position',
      'Choose which move to go back through.'
    );
  }

  function handleForward(playSound = false) {
    openMoveSelection(
      outgoingMoves.map(move => ({
        positionId: move.targetPositionId,
        move: move.san,
        sourcePositionId: state.currentPositionId,
        targetPositionId: move.targetPositionId
      })),
      'Choose a next position',
      'Choose which move to go forward through.',
      playSound
    );
  }

  function handleMoveSelection(positionId: string) {
    navigateToPosition(positionId);
    setMoveSelection(null);
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      const target = event.target;
      if (target instanceof HTMLElement) {
        if (
          target.isContentEditable ||
          target.closest('input, textarea, select')
        ) return;
        const dialog = target.closest('[role="dialog"]');
        if (dialog && !dialog.classList.contains('move-selection-dialog')) return;
      }

      if (moveSelection) {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          setSelectedMoveIndex(index => {
            const count = moveSelection.choices.length;
            return (index + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
          });
          return;
        }

        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          event.stopPropagation();
          const choice = moveSelection.choices[selectedMoveIndex];
          if (event.key === 'ArrowRight') {
            playSoundForMove(choice.sourcePositionId, choice.targetPositionId);
          }
          handleMoveSelection(
            event.key === 'ArrowLeft' ? choice.sourcePositionId : choice.targetPositionId
          );
        } else if (event.key === 'Enter') {
          event.preventDefault();
          const choice = moveSelection.choices[selectedMoveIndex];
          if (choice.sourcePositionId === state.currentPositionId) {
            playSoundForMove(choice.sourcePositionId, choice.targetPositionId);
          }
          handleMoveSelection(choice.positionId);
        }
        return;
      }

      if (document.querySelector('[role="dialog"]') || trainingMode) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopPropagation();
        handleBack();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        handleForward(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moveSelection, selectedMoveIndex, trainingMode, state.currentPositionId, incomingMoves, outgoingMoves]);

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
      {moveSelection && (
        <div className="move-selection-overlay">
          <section
            className="move-selection-dialog"
            style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-selection-title"
          >
            <header
              className="move-selection-header"
              style={{ backgroundColor: currentTheme.headerBackground }}
            >
              <h2 id="move-selection-title">{moveSelection.title}</h2>
              <button
                type="button"
                onClick={() => setMoveSelection(null)}
                aria-label="Close move selection"
              >
                ×
              </button>
            </header>
            <div className="move-selection-content">
              <p>{moveSelection.message}</p>
              <div className="move-selection-choices">
                {moveSelection.choices.map((choice, index) => (
                  <button
                    key={`${choice.positionId}-${index}`}
                    type="button"
                    className={`move-selection-choice ${index === selectedMoveIndex ? 'selected' : ''}`}
                    aria-pressed={index === selectedMoveIndex}
                    onFocus={() => setSelectedMoveIndex(index)}
                    onClick={() => handleMoveSelection(choice.positionId)}
                  >
                    <span>{choice.move}</span>
                  </button>
                ))}
              </div>
              <div className="move-selection-actions">
                <button
                  type="button"
                  onClick={() => setMoveSelection(null)}
                  style={{ backgroundColor: currentTheme.accent }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      <div className="resizable-wrapper">
        <div className={`turn-indicator ${sideToMove.toLowerCase()}`} role="status" aria-live="polite">
          <span className="turn-indicator-dot" aria-hidden="true" />
          {sideToMove} to move
        </div>
        <ReactChessboard 
          options={{
            position: trainingMode ? trainingFen : currentPosition?.fen || INITIAL_POSITION_FEN,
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
      <div className="editing-mode-controls">
        <div className="editing-mode-buttons">
          {!trainingMode && (
            <>
              <button
                className="edit-button"
                onClick={handleBack}
                disabled={incomingMoves.length === 0}
                style={{
                  backgroundColor: currentTheme.accent,
                  color: '#ffffff',
                  opacity: incomingMoves.length > 0 ? 1 : 0.5
                }}
                title="Back to previous position"
                aria-label="Back to previous position"
              >
                &lt;
              </button>
              <button
                className="edit-button"
                onClick={() => handleForward()}
                disabled={outgoingMoves.length === 0}
                style={{
                  backgroundColor: currentTheme.accent,
                  color: '#ffffff',
                  opacity: outgoingMoves.length > 0 ? 1 : 0.5
                }}
                title="Forward to next position"
                aria-label="Forward to next position"
              >
                &gt;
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Chessboard;
