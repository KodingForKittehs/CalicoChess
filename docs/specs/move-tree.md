# Move Tree

The Move Tree presents the shared position graph as a compact, PGN-like variation tree.

## Display

- Show consecutive moves inline in a row, with standard move numbers and SAN.
- End a row when the resulting position has multiple continuations. Show each continuation as an indented child row, preserving stored order and giving all moves equal visual weight.
- Provide expand/collapse controls for rows with variations. Variations are expanded by default.
- Provide a control to collapse branches outside the current position's path, leaving that path (including the current position's continuations) expanded.
- Clicking a move navigates to the position it reaches, expanding its response branch and any collapsed branches along the path. Highlight the current move and keep it visible while navigating.
- Show move comments and tags configured for Move Tree display beside the relevant move. Clicking a tag navigates to that position.

## Shared graph behavior

- Positions are shared across move paths. Expand each position's continuations at only one occurrence; later moves that transpose to it link to that existing occurrence instead of duplicating its subtree.
- Activating a transposition link navigates to the shared position and scrolls to its displayed occurrence.
- If a move reaches a position already on the current path, show a cycle marker and stop expanding that path.
