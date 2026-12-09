# Source documentation validation

`pnpm docs:source` first runs `docs:source:check` and then TypeDoc. The source
checker requires comments on authored API/type declarations, including their
properties and methods. Object literal data fields are intentionally excluded.
TypeDoc validates exported references and links and generates the source reference.
Its `notDocumented` check is disabled because inferred anonymous literal types
otherwise require duplicate comments for configuration data already described by
the declared interfaces. This does not disable the mandatory source comment check.

Locale JSON is excluded from the source API reference. Its inferred `__object`
sections (app, logViewer, update, presentation) are explicitly listed as intentionally
not exported; other missing exports remain errors. Validation warnings remain fatal.
