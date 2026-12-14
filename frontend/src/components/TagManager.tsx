import { useState } from 'react'
import { useAppState } from '../contexts/useAppState'
import { useConfirmationDialog } from '../contexts/useConfirmationDialog'
import './TagManager.css'

interface TagManagerProps {
  isOpen: boolean
  onClose: () => void
}

function TagManager({ isOpen, onClose }: TagManagerProps) {
  const { state, currentTheme, addTag, updateTag, deleteTag } = useAppState()
  const { confirm } = useConfirmationDialog()
  const [newTagName, setNewTagName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  if (!isOpen) return null

  const handleCreateTag = (e: React.FormEvent) => {
    e.preventDefault()
    if (newTagName.trim()) {
      addTag(newTagName.trim())
      setNewTagName('')
    }
  }

  const handleStartEdit = (id: string, name: string) => {
    setEditingId(id)
    setEditName(name)
  }

  const handleSaveEdit = (id: string) => {
    if (editName.trim()) {
      updateTag(id, { name: editName.trim() })
      setEditingId(null)
    }
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setEditName('')
  }

  const handleOverlayClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose()
    }
  }

  const handleDelete = async (id: string) => {
    const tag = state.tags.find(item => item.id === id)
    if (!tag) return
    const confirmed = await confirm({
      title: 'Delete tag?',
      message: `Are you sure you want to delete "${tag.name}"?`,
      confirmLabel: 'Delete',
      destructive: true
    })
    if (confirmed) deleteTag(tag.id)
  }

  const tagCounts = new Map(state.tags.map(tag => [tag.id, { positions: 0, moves: 0 }]))
  for (const [positionId, tagIds] of Object.entries(state.positionTags)) {
    if (!state.positions[positionId]) continue
    for (const tagId of new Set(tagIds)) {
      const counts = tagCounts.get(tagId)
      if (counts) counts.positions += 1
    }
  }
  for (const [positionId, taggedMoves] of Object.entries(state.moveTags)) {
    const position = state.positions[positionId]
    if (!position) continue
    for (const move of position.moves) {
      for (const tagId of new Set(taggedMoves[move.uci] || [])) {
        const counts = tagCounts.get(tagId)
        if (counts) counts.moves += 1
      }
    }
  }

  return (
    <div className="tag-manager-overlay" onClick={handleOverlayClick}>
      <div 
        className="tag-manager"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tag-manager-title"
        style={{
          backgroundColor: currentTheme.cardBackground,
          color: currentTheme.foreground
        }}
      >
        <div 
          className="tag-manager-header"
          style={{
            backgroundColor: currentTheme.headerBackground,
            color: currentTheme.headerForeground
          }}
        >
          <h2 id="tag-manager-title">Tag Manager</h2>
          <button 
            className="close-button" 
            onClick={onClose}
            style={{ color: currentTheme.headerForeground }}
          >
            ×
          </button>
        </div>

        <div className="tag-manager-content">
          <form onSubmit={handleCreateTag} className="create-tag-form">
            <h3>Create Tag</h3>
            <div className="form-group">
              <label htmlFor="tag-name">Name:</label>
              <input
                id="tag-name"
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="e.g., King's Indian Defense"
                required
              />
            </div>
            <button 
              type="submit" 
              className="create-button"
              style={{ backgroundColor: currentTheme.accent }}
            >
              Create Tag
            </button>
          </form>

          <div className="tag-list">
            <h3>Your Tags</h3>
            {state.tags.length === 0 ? (
              <p className="empty-message">No tags yet. Create one above!</p>
            ) : (
              <ul>
                {state.tags.map((tag) => (
                  <li key={tag.id} className="tag-item">
                    {editingId === tag.id ? (
                      <div className="edit-form">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="edit-input"
                        />
                        <div className="edit-actions">
                          <button 
                            onClick={() => handleSaveEdit(tag.id)} 
                            className="save-button"
                            style={{ backgroundColor: currentTheme.accent }}
                          >
                            Save
                          </button>
                          <button onClick={handleCancelEdit} className="cancel-button">
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="tag-info">
                        <div className="tag-details">
                          <span className="tag-name">{tag.name}</span>
                          <span className="tag-usage">
                            {tagCounts.get(tag.id)?.positions || 0} positions · {tagCounts.get(tag.id)?.moves || 0} moves
                          </span>
                          <label className="tag-property">
                            <input
                              type="checkbox"
                              checked={tag.usedForStudies !== false}
                              onChange={event => updateTag(tag.id, { usedForStudies: event.target.checked })}
                            />
                            Used for studies
                          </label>
                          <label className="tag-property">
                            <input
                              type="checkbox"
                              checked={tag.showInMoveTree === true}
                              onChange={event => updateTag(tag.id, { showInMoveTree: event.target.checked })}
                            />
                            Show tag in Move Tree
                          </label>
                        </div>
                        <div className="tag-actions">
                          <button
                            onClick={() => handleStartEdit(tag.id, tag.name)}
                            className="edit-button"
                            style={{ backgroundColor: currentTheme.accent }}
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(tag.id)}
                            className="delete-button"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default TagManager
