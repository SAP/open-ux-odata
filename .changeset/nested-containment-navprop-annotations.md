---
'@sap-ux/annotation-converter': patch
---

fix: support nested containment navigation property annotations

`convertNavigationProperty()` now resolves container-path annotations for deeply nested
containment navigation properties by walking up the containment chain (e.g.
`Namespace.Container/Root/_Child/_GrandChild`), instead of only single-level containment.
It also merges the container-path annotations with the entity-type-path annotations rather
than preferring one form, so `Capabilities` restrictions (e.g. `DeleteRestrictions`/
`UpdateRestrictions`) are no longer hidden by the presence of an entity-type-path annotation
such as `Common.Composition`.
