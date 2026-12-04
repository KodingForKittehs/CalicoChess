# Project documentation

Use these documents as durable project context when changing CalicoChess:

- [Data model spec](./specs/data-model.md): current position graph, tag relationships, identity rules, and persistence behavior.
- [ADR 0001: Shared position graph and tags](./adr/0001-shared-position-graph-and-tags.md): the rationale and tradeoffs behind replacing repertoire-owned position trees.
- [ADR template](./adr/template.md): starting format for future decision records.

Specs describe current required behavior and invariants. ADRs preserve the reasoning behind significant decisions. When a decision changes, add a superseding ADR and update the applicable spec; keep the original ADR as a historical record.
