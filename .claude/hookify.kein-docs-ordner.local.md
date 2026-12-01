---
name: warn-docs-folder
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: (^|/)docs/
---

**`docs/` ist kein Ort für Projektdokumente (D-001).**

Projektdokumente gehören nach `project-docs/`.
