---
'@sap-ux/fe-mockserver-core': patch
---

fix: reduce per-request CPU overhead in the mock server

- `parseFilter`, `parseApply` and `parseSearch` now reuse a single chevrotain parser instance instead of building a new one (including `performSelfAnalysis`) on every call.
- `cleanupHierarchies()` now returns early for entity types without a `RecursiveHierarchy`, resolves the hierarchy property paths once per call instead of once per row and property, and only deletes properties that are actually present.
- Response data is only serialized for the `Response Data:` log message when response logging is enabled.
- `$select` handling uses `Set` lookups for key and navigation property names instead of scanning the property arrays for every property of every row.
