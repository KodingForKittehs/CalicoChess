# Data model: shared position graph and tags

## Purpose

Represent each chess position once, connect positions through moves, and organize positions with tags rather than storing a separate position tree in each repertoire.

## Model

`AppState` stores:

- `positions`: a map of position ID to `PositionNode`.
- `tags`: tag definitions (`id`, `name`, and timestamps).
- `positionTags`: a many-to-many association from position IDs to tag IDs.
- `currentPositionId`: the position currently shown on the board and in Move Explorer.
- `selectedTagId`: the optional active tag used when adding positions.

A `PositionNode` stores its FEN, optional position comment/evaluation, and outgoing `PositionMove` edges. Each edge stores SAN, UCI, its target position ID, and optional move annotations. The initial chess position is the graph root.

## Invariants and behavior

- Positions are shared across all graph paths and tags. A transposition reuses the same position node.
- A position ID is derived from the first four FEN fields: piece placement, side to move, castling rights, and en-passant target. Halfmove and fullmove counters are not part of identity.
- Moves are directed edges. The graph may contain cycles; consumers must guard traversal against revisiting nodes.
- Within a source position, UCI identifies an outgoing move edge; adding an existing edge reuses its target position instead of duplicating it.
- Tags are separate from positions. One position may have zero or more tags, and one tag may apply to many positions.
- The active tag is optional and does not filter the graph. When selected, newly added target positions receive that tag. Existing positions can be tagged or untagged from Move Explorer.
- Deleting a tag removes its position associations and clears it if it is the active tag.
- Move comments and main-line markers currently belong to the shared edge, not to a tag-specific view. If the same edge needs different annotations or recommendations under different tags, model that as a tag-to-edge association rather than duplicating positions.

## Persistence

The browser stores this model under `calicoChessGraphState`; preferences and app data remain client-side. The current schema starts fresh under this key rather than migrating the previous `calicoChessState` repertoire format. State export/import uses the same graph-oriented app-state shape.

## Implementation map

- Types, FEN-based position IDs, defaults, and persistence: `frontend/src/utils/appState.ts`
- Tag and graph operations: `frontend/src/contexts/AppStateContext.tsx`
- Move creation and board navigation: `frontend/src/components/Chessboard.tsx`
- Graph traversal and current-position tag editing: `frontend/src/components/MoveExplorer.tsx`
- Tag selection and management UI: `frontend/src/components/TagSelector.tsx` and `frontend/src/components/TagManager.tsx`

## Considerations for future changes

The halfmove clock is excluded from node identity, although it can affect the fifty-move draw rule. If the app begins modeling rule-sensitive game histories or training outcomes, revisit whether that context belongs on a position, path, or separate game-state record. Likewise, keep tag-specific move preferences out of shared edges if those preferences can differ by tag.
