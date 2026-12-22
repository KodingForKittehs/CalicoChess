import { useState } from 'react'
import Chessboard from './components/Chessboard'
import Menu from './components/Menu'
import MoveExplorer from './components/MoveExplorer'
import StatsModal from './components/StatsModal'
import SettingsModal from './components/SettingsModal'
import StudyMode from './components/StudyMode'
import TagManager from './components/TagManager'
import { useAppState } from './contexts/useAppState'
import './App.css'
import versionFile from './version.json'

function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isStatsOpen, setIsStatsOpen] = useState(false)
  const [isTagManagerOpen, setIsTagManagerOpen] = useState(false)
  const [isStudySetupOpen, setIsStudySetupOpen] = useState(false)
  const [isStudying, setIsStudying] = useState(false)
  const { state, currentTheme, updateBoardSize } = useAppState()

  const handleSettings = () => {
    setIsSettingsOpen(true)
  }

  const handleStats = () => {
    setIsSettingsOpen(false)
    setIsStatsOpen(true)
  }

  const handleCloseSettings = () => {
    setIsSettingsOpen(false)
  }

  const handleTags = () => {
    setIsTagManagerOpen(true)
  }

  const handleCloseTagManager = () => {
    setIsTagManagerOpen(false)
  }

  const handleStudy = () => {
    if (isStudying) {
      setIsStudying(false)
    } else {
      setIsStudySetupOpen(true)
    }
  }

  return (
    <div 
      className="app" 
      style={{ 
        background: currentTheme.background,
        color: currentTheme.foreground 
      }}
    >
      <div className="app-container">
        <Menu
          onSettings={handleSettings}
          onTags={handleTags}
          onStudy={handleStudy}
          isStudying={isStudying}
        />
        {!isStudying && (
          <div className="main-content">
            {state.preferences.swapBoardExplorer ? (
              <>
                <MoveExplorer />
                <Chessboard
                  lightSquareColor={state.preferences.lightSquareColor}
                  darkSquareColor={state.preferences.darkSquareColor}
                  boardSize={state.preferences.boardSize}
                  onBoardSizeChange={updateBoardSize}
                />
              </>
            ) : (
              <>
                <Chessboard
                  lightSquareColor={state.preferences.lightSquareColor}
                  darkSquareColor={state.preferences.darkSquareColor}
                  boardSize={state.preferences.boardSize}
                  onBoardSizeChange={updateBoardSize}
                />
                <MoveExplorer />
              </>
            )}
          </div>
        )}
        <StatsModal isOpen={isStatsOpen} onClose={() => setIsStatsOpen(false)} />
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={handleCloseSettings}
          onStats={handleStats}
        />
        <TagManager
          isOpen={isTagManagerOpen}
          onClose={handleCloseTagManager}
        />
        <StudyMode
          isOpen={isStudySetupOpen}
          isActive={isStudying}
          onStart={() => {
            setIsStudySetupOpen(false)
            setIsStudying(true)
          }}
          onEnd={() => setIsStudying(false)}
          onClose={() => setIsStudySetupOpen(false)}
        />
        <div style={{
          textAlign: 'center',
          marginTop: '12px',
          fontSize: '0.8rem',
          color: currentTheme.headerForeground
        }}>
          <a
            href="https://github.com/KodingForKittehs/CalicoChess"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: currentTheme.headerForeground }}
          >
            Calico Chess
          </a>
          {' - Version '}{versionFile.version}
        </div>
        <section className="visually-hidden" aria-labelledby="seo-intro-title">
          <h1 id="seo-intro-title">Study and organize chess positions</h1>
          <p>
            Calico Chess is a chess position study tool for saving positions and
            the moves that connect them. Organize your studies with tags, explore
            your recorded move tree, and practice recalling positions with focused
            study sessions.
          </p>
          <p>
            Your chess positions and preferences stay in your browser. Export
            your app state to back it up or import it on another device.
          </p>
        </section>
      </div>
    </div>
  )
}

export default App
