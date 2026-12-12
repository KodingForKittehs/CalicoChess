import { useAppState } from '../contexts/AppStateContext'
import './Menu.css'

interface MenuProps {
  onSettings?: () => void
  onStats?: () => void
  onTags?: () => void
  onStudy?: () => void
  isStudying?: boolean
}

function Menu({ onSettings, onStats, onTags, onStudy, isStudying = false }: MenuProps) {
  const { currentTheme } = useAppState()

  return (
    <div 
      className="menu" 
      style={{ 
        backgroundColor: currentTheme.cardBackground,
        color: currentTheme.foreground 
      }}
    >
      <div className="menu-section">
        <button
          className="menu-button"
          onClick={onStudy}
          style={{
            backgroundColor: currentTheme.accent,
            borderColor: currentTheme.accent,
            color: '#ffffff'
          }}
        >
          {isStudying ? 'End Study' : 'Study Positions'}
        </button>
        <button 
          className="menu-button" 
          onClick={onTags}
          style={{
            backgroundColor: currentTheme.accent,
            borderColor: currentTheme.accent,
            color: '#ffffff'
          }}
        >
          Manage Tags
        </button>
        <button
          className="menu-button"
          onClick={onStats}
          style={{
            backgroundColor: currentTheme.accent,
            borderColor: currentTheme.accent,
            color: '#ffffff'
          }}
        >
          Stats
        </button>
        <button 
          className="menu-button" 
          onClick={onSettings}
          style={{
            backgroundColor: currentTheme.accent,
            borderColor: currentTheme.accent,
            color: '#ffffff'
          }}
        >
          Settings
        </button>
        {/* Swap control moved to Settings modal */}
      </div>
    </div>
  )
}

export default Menu
