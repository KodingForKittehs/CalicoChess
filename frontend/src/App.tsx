import { useState } from 'react'
import Chessboard from './components/Chessboard'
import Menu from './components/Menu'
import MoveExplorer from './components/MoveExplorer'
import SettingsModal from './components/SettingsModal'
import TagManager from './components/TagManager'
import TagSelector from './components/TagSelector'
import { useAppState } from './contexts/AppStateContext'
import './App.css'
import versionFile from './version.json'

function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isTagManagerOpen, setIsTagManagerOpen] = useState(false)
  const [isTagSelectorOpen, setIsTagSelectorOpen] = useState(false)
  const { state, currentTheme, updateBoardSize } = useAppState()

  const handleSettings = () => {
    setIsSettingsOpen(true)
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

  const handleSelectTag = () => {
    setIsTagSelectorOpen(true)
  }

  const handleCloseTagSelector = () => {
    setIsTagSelectorOpen(false)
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
          onSelectTag={handleSelectTag}
        />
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
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={handleCloseSettings}
        />
        <TagManager
          isOpen={isTagManagerOpen}
          onClose={handleCloseTagManager}
        />
        <TagSelector
          isOpen={isTagSelectorOpen}
          onClose={handleCloseTagSelector}
        />
        <div style={{textAlign: 'center', marginTop: '12px', fontSize: '0.8rem', opacity: 0.8}}>
          Version {versionFile.version}
        </div>
      </div>
    </div>
  )
}

export default App
