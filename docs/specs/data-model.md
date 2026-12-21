# Data model: shared position graph and tags

## Purpose

Represent each chess position once, connect positions through moves, and organize positions with tags rather than storing a separate position tree in each repertoire.

## Model

`AppState` stores:

- `positions`: a map of position ID to `PositionNode`.
- `tags`: tag definitions (`id`, `name`, timestamps, and optional study/Move Tree display settings).
- `positionTags`: a many-to-many association from position IDs to tag IDs.
- `moveTags`: tag assignments keyed by source position ID and outgoing move UCI.
- `reviewSchedule`: per-position spaced-repetition intervals and attempt totals.
- `reviewHistory`: per-position uniquely identified review attempts and the schedule baseline used to replay them during import.
- `collapsedMoveTreeNodes`: position IDs whose Move Tree continuations are collapsed.
- `currentPositionId`: the position currently shown on the board and in Move Explorer.
- `positionHistory` and `positionHistoryIndex`: the most recent navigation history and the current undo/redo location.

A `PositionNode` stores its FEN, optional position comment/manual evaluation, and outgoing `PositionMove` edges. Each edge stores SAN, UCI, its target position ID, and optional move annotations. The initial chess position is the graph root.

## Invariants and behavior

- Positions are shared across all graph paths and tags. A transposition reuses the same position node.
- A position ID is derived from the first four FEN fields: piece placement, side to move, castling rights, and en-passant target. Halfmove and fullmove counters are not part of identity.
- Moves are directed edges. The graph may contain cycles; consumers must guard traversal against revisiting nodes.
- Within a source position, UCI identifies an outgoing move edge; adding an existing edge reuses its target position instead of duplicating it.
- The order of outgoing moves is meaningful: the first move is the preferred line, and users can reorder outgoing moves from Details or the next-position chooser. This order is persisted with the position graph and is used by move navigation and the Move Tree. When the **Choose first move automatically** preference is enabled, forward navigation follows the first outgoing move and backward navigation selects the first incoming move without showing a chooser.
- Tags are separate from positions. One position may have zero or more tags, and one tag may apply to many positions.
- Move tags belong to a directed edge, identified by its source position and UCI. They do not tag the destination position, so a tagged move can be studied without removing alternate moves from the shared graph.
- New positions and moves are not automatically tagged. Positions can be tagged from Details; moves can be tagged by right-clicking them in the Move Tree or Details.
- Study mode accepts one or more tags enabled for study and includes positions tagged with **any** selected tag, either directly or through an outgoing move. Tags without an explicit study setting remain eligible for backwards compatibility; newly created tags are enabled by default. A position is studyable only when it has at least one outgoing move. When one or more outgoing moves match the selected tags, only those moves are correct study answers; otherwise, position tags retain the behavior of accepting any recorded outgoing move. Study attempts do not add graph moves.
- Review history belongs to the shared position, not a tag, so a transposed position has one schedule across all of its tags. New cards are due immediately. The current scheduler uses an SM-2-inspired interval: correct reviews schedule 1 day, then 6 days, then round the previous interval times the ease factor (initially 2.5); a miss resets repetitions and schedules the card in 1 day while reducing ease by 0.2 (minimum 1.3). Attempts, successes, failures, last-review time, and due time are persisted and included in export/import. Each newly recorded attempt has a unique ID; imports union attempts by ID and replay them chronologically, so importing the same backup again does not count its attempts twice. Existing aggregate review records are retained as the baseline for newly recorded attempts.
- By default, only due positions are offered. Missed cards are therefore not repeated in the same session; skipped cards are also omitted from the current session without recording an attempt and remain due for a later session. If no selected cards are due, study mode reports the next scheduled review time when one exists.
- Study setup can optionally include every position matching the selected study tags, even when its review is scheduled for the future. This bypasses existing review history for session eligibility only; newly answered positions still record attempts, and each eligible position is offered at most once in that session.
- Study mode can automatically continue to the next position after an answered position. The delay is a persisted preference in seconds, defaulting to zero (disabled); the delay applies to both correct and incorrect answers. Skipping a position continues immediately as before.
- After an incorrect study answer, feedback includes comments on the played move and on the correct study move(s), when those moves have comments.
- Move comments and main-line markers belong to the shared edge. Move tags also belong to the shared edge and are stored independently from position tags.
- Manual position evaluations are numeric pawn scores from White's perspective: positive favors White and negative favors Black. Details can also show a calculated evaluation, derived from scored continuations by selecting the maximum child score when White is to move and the minimum when Black is to move. A manual score is an anchor when calculating prior positions, but the current position's calculated score is still derived from its continuations; a link navigates to the manual evaluation that sourced the calculated score. Calculated values are not persisted. Non-numeric legacy evaluation strings remain displayable but are not used in score propagation. Traversal guards against graph cycles.
- Move Explorer provides a move-tree view, current-position details (including its comment, evaluation, and only its assigned tags), and an edge view listing incoming and outgoing moves. The Move Tree can navigate to an existing position from a FEN, matching the first four FEN fields used for position identity. Position comments can be added, edited, or cleared from Details. Right-clicking a move in either view opens its tag editor, where move comments can also be added, edited, or cleared. The move tag editor opens a dedicated subtree-tag dialog for replacing or deleting a tag on the selected move and throughout positions and moves reachable from that move, including descendants behind untagged moves. Source tags can be selected from anywhere in the subtree even when the selected move has no tag. Shared positions and moves are included; updating them changes their tags on every route through the graph. Moves with comments show a chat bubble in the Move Tree; hovering shows the comment, and clicking opens that move's editor. Moves leading to commented positions have a separate comment icon in the Move Tree; hovering shows the comment, and clicking opens Details for that position. Tags configured to show in the Move Tree appear after moves that reach positions assigned those tags and after tagged moves; every move with one or more tags also has a marker, even when its tag names are hidden. Newly created tags are shown by default. Position tags are edited from Details, and move tags are edited by right-clicking a move in either view; tag assignments apply as soon as they are selected. Incoming edges are derived from the graph; outgoing edges come from the selected position's moves.
- Collapsed Move Tree branches are persisted by their branch position ID, so the collapsed state survives reloads and follows the position rather than its traversal path.
- Navigating to a position expands its collapsed continuation branch as well as any collapsed branches along the path from the initial position.
- Position navigation records up to the latest 50 distinct consecutive visits. Undo and redo move through this persisted history; navigating to a new position after undo discards the redo branch. The board exposes undo and redo controls outside study mode, while its existing previous/next controls continue to follow graph edges.
- Positions can be deleted from Details or by right-clicking a move in the Move Tree (which deletes the position reached by that move), except for the initial position. Deletion removes all incoming edges and deletes descendants that are no longer reachable from the initial position, while preserving transposed positions that remain reachable. Position tags, review history, collapsed state, and move tags for deleted positions or removed edges are also cleared; the confirmation reports the total number of positions to be deleted.

## Persistence

The browser stores this model under `calicoChessGraphState`; preferences and app data remain client-side. Large states are compressed transparently in localStorage and are decompressed when loaded; uncompressed state values remain readable for backwards compatibility. Collapsed Move Tree branch positions and position navigation history are included in browser persistence and state export/import. The current schema starts fresh under this key rather than migrating the previous `calicoChessState` repertoire format. State export/import uses the same graph-oriented app-state shape. Importing a state file merges it into the current state without replacing existing values: existing preferences, position and move fields, and tag settings win; new positions, moves, comments, tags, tag assignments, review attempts, and collapsed branches are added. Review attempts are deduplicated by ID and schedules are recalculated from the shared baseline and combined attempts. Duplicate comments and assignments are not added, and matching tags are identified by ID or exact name. Review totals from backups created before attempt histories were introduced remain as baselines; individual attempts made in those old backups cannot be deduplicated against each other.

PGN import adds its legal moves, resulting positions, and comments to the shared graph without replacing existing data. Comments are attached to the position on the board where they occur, including in variations; distinct comments for an existing position are appended without duplicating identical comments. Imported moves receive a tag named from the PGN filename, allowing the repertoire to be identified in the Move Tree and selected for study; repeated positions and moves reuse existing graph entries. Branches in large graphs start collapsed in the Move Tree for responsiveness. A game starting from a custom FEN is accepted only when that position is already in the graph, since the Move Tree is rooted at the standard starting position.

## Implementation map

- Types, FEN-based position IDs, defaults, and persistence: `frontend/src/utils/appState.ts`
- Tag and graph operations: `frontend/src/contexts/AppStateContext.tsx`
- Move creation and board navigation: `frontend/src/components/Chessboard.tsx`
- Graph traversal and current-position tag editing: `frontend/src/components/MoveExplorer.tsx`
- Tag management UI: `frontend/src/components/TagManager.tsx`
- Spaced-repetition scheduling and tag-filtered move selection: `frontend/src/utils/study.ts`; study UI and move checking: `frontend/src/components/StudyMode.tsx`

## Considerations for future changes

The halfmove clock is excluded from node identity, although it can affect the fifty-move draw rule. If the app begins modeling rule-sensitive game histories or training outcomes, revisit whether that context belongs on a position, path, or separate game-state record. Likewise, keep tag-specific move preferences out of shared edges if those preferences can differ by tag.
The interval policy is deliberately isolated in `utils/study.ts` and covered by focused tests so the scheduling algorithm can be replaced without changing the graph or study UI.
