---
name: code-simplification
description: Smallest change that holds — cut the dead, fold the repeated, shrink the surface. Use when code carries weight it no longer earns.
seat: writer
origin: authored fresh for Dispatch (no source text; roster intent per prose-skills.md)
---

# Code Simplification

Smallest change that holds: remove what serves nothing, fold what repeats, name what remains.

1. Cut the dead. Code with no caller, flags never set, branches never taken — delete after confirming no reference; report unrelated dead finds with locations, never silently.
2. Fold the repeated. Same logic shape in two places becomes one helper; three places demand it. Keep the helper beside its callers.
3. Shrink the surface. Fewer params, fewer branches, fewer concepts per unit; split units that change for unrelated reasons.
4. Name the remains. Every surviving name states its job; rename what misleads, comment only what surprises.
5. Prove it still holds. Tests and typecheck run after every cut; a red gate restores and rethinks, never pushes through.
