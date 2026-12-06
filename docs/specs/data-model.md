# Data model: shared position graph and tags

## Purpose

Represent each chess position once, connect positions through moves, and organize positions with tags rather than storing a separate position tree in each repertoire.

## Model

`AppState` stores:

- `positions`: a map of position ID to `PositionNode`.
- `tags`: tag definitions (`id`, `name`, timestamps, and optional study/Move Tree display settings).
- `positionTags`: a many-to-many association from position IDs to tag IDs.
- `reviewSchedule`: per-position spaced-repetition intervals and attempt totals.
- `collapsedMoveTreeNodes`: position IDs whose Move Tree continuations are collapsed.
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
- Study mode accepts one or more tags enabled for study and includes positions tagged with **any** selected tag. Tags without an explicit study setting remain eligible for backwards compatibility; newly created tags are enabled by default. A position is studyable only when it has at least one outgoing move; any recorded outgoing move is accepted as a correct answer. Study attempts do not add graph moves.
- Review history belongs to the shared position, not a tag, so a transposed position has one schedule across all of its tags. New cards are due immediately. The current scheduler uses an SM-2-inspired interval: correct reviews schedule 1 day, then 6 days, then round the previous interval times the ease factor (initially 2.5); a miss resets repetitions and schedules the card in 1 day while reducing ease by 0.2 (minimum 1.3). Attempts, successes, failures, last-review time, and due time are persisted and included in export/import.
- Only due positions are offered. Missed cards are therefore not repeated in the same session; if no selected cards are due, study mode reports the next scheduled review time when one exists.
- Move comments and main-line markers currently belong to the shared edge, not to a tag-specific view. If the same edge needs different annotations or recommendations under different tags, model that as a tag-to-edge association rather than duplicating positions.
- Move Explorer provides a move-tree view, current-position details (including its comment, evaluation, and only its assigned tags), and an edge view listing incoming and outgoing moves. Tags configured to show in the Move Tree appear after moves that reach positions assigned those tags; newly created tags are shown by default. Tags are edited in a multi-select dialog from Details. Incoming edges are derived from the graph; outgoing edges come from the selected position's moves.
- Collapsed Move Tree branches are persisted by their branch position ID, so the collapsed state survives reloads and follows the position rather than its traversal path.

## Persistence

The browser stores this model under `calicoChessGraphState`; preferences and app data remain client-side. Collapsed Move Tree branch positions are included in browser persistence and state export/import. The current schema starts fresh under this key rather than migrating the previous `calicoChessState` repertoire format. State export/import uses the same graph-oriented app-state shape.

## Implementation map

- Types, FEN-based position IDs, defaults, and persistence: `frontend/src/utils/appState.ts`
- Tag and graph operations: `frontend/src/contexts/AppStateContext.tsx`
- Move creation and board navigation: `frontend/src/components/Chessboard.tsx`
- Graph traversal and current-position tag editing: `frontend/src/components/MoveExplorer.tsx`
- Tag selection and management UI: `frontend/src/components/TagSelector.tsx` and `frontend/src/components/TagManager.tsx`
- Spaced-repetition scheduling: `frontend/src/utils/study.ts`; study UI and move checking: `frontend/src/components/StudyMode.tsx`

## Considerations for future changes

The halfmove clock is excluded from node identity, although it can affect the fifty-move draw rule. If the app begins modeling rule-sensitive game histories or training outcomes, revisit whether that context belongs on a position, path, or separate game-state record. Likewise, keep tag-specific move preferences out of shared edges if those preferences can differ by tag.
The interval policy is deliberately isolated in `utils/study.ts` and covered by focused tests so the scheduling algorithm can be replaced without changing the graph or study UI.
