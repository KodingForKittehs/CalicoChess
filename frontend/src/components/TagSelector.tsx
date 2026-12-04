import { useAppState } from '../contexts/AppStateContext'
import './TagSelector.css'

interface TagSelectorProps {
  isOpen: boolean
  onClose: () => void
}

function TagSelector({ isOpen, onClose }: TagSelectorProps) {
  const { state, currentTheme, selectTag } = useAppState()

  if (!isOpen) return null

  const handleSelectTag = (tagId: string | null) => {
    selectTag(tagId)
    onClose()
  }

  const handleCancel = () => {
    onClose()
  }

  return (
    <div className="tag-selector-overlay">
      <div 
        className="tag-selector"
        style={{
          backgroundColor: currentTheme.cardBackground,
          color: currentTheme.foreground
        }}
      >
        <div 
          className="tag-selector-header"
          style={{
            backgroundColor: currentTheme.headerBackground,
            color: '#ffffff'
          }}
        >
          <h2>Select Tag</h2>
          <button 
            className="close-button" 
            onClick={handleCancel}
            style={{ color: '#ffffff' }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="tag-selector-content">
          <p className="instruction-text">
            Select a tag to apply it to new positions you add. Existing positions can have multiple tags.
          </p>
          <div className="tag-cards">
            <div className="tag-card">
              <div className="tag-card-header">
                <h3>No active tag</h3>
              </div>
              <div className="tag-card-actions">
                <button
                  className="mode-button"
                  onClick={() => handleSelectTag(null)}
                  style={{
                    backgroundColor: currentTheme.accent,
                    color: '#ffffff'
                  }}
                >
                  No active tag
                </button>
              </div>
            </div>
            {state.tags.map((tag) => (
              <div
                key={tag.id}
                className="tag-card"
                style={{ borderColor: currentTheme.accent }}
              >
                <div className="tag-card-header">
                  <h3>{tag.name}</h3>
                  {state.selectedTagId === tag.id && <span className="tag-badge">Active</span>}
                </div>
                <div className="tag-card-stats">
                  <p className="tag-stat">
                    Positions: {Object.values(state.positionTags).filter(ids => ids.includes(tag.id)).length}
                  </p>
                </div>
                <div className="tag-card-actions">
                  <button
                    className="mode-button"
                    onClick={() => handleSelectTag(tag.id)}
                    style={{
                      backgroundColor: currentTheme.accent,
                      color: '#ffffff'
                    }}
                  >
                    Use Tag
                  </button>
                </div>
              </div>
            ))}
          </div>
          {state.tags.length === 0 && (
            <div className="empty-state">
              <p>No tags yet. Create one in the Tag Manager.</p>
            </div>
          )}
        </div>

        <div className="tag-selector-footer">
          <button 
            className="cancel-button" 
            onClick={handleCancel}
            style={{
              backgroundColor: currentTheme.accent,
              color: '#ffffff'
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

export default TagSelector
