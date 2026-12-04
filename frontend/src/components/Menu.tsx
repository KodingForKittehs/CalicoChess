import { useAppState } from '../contexts/AppStateContext'
import './Menu.css'

interface MenuProps {
  onSettings?: () => void
  onTags?: () => void
  onSelectTag?: () => void
  onStudy?: () => void
  isStudying?: boolean
}

function Menu({ onSettings, onTags, onSelectTag, onStudy, isStudying = false }: MenuProps) {
  const { state, currentTheme } = useAppState()
  const selectedTag = state.selectedTagId
    ? state.tags.find(tag => tag.id === state.selectedTagId)
    : null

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
          className="menu-button active-tag-button"
          onClick={onSelectTag}
          style={{
            backgroundColor: currentTheme.accent,
            borderColor: currentTheme.accent,
            color: '#ffffff'
          }}
        >
          {selectedTag ? `Active tag: ${selectedTag.name}` : 'No active tag'}
        </button>
        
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
