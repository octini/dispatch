---
name: finishing-a-development-branch
description: Close a branch cleanly — green gate, faithful diff, reviewed merge, tidy tail. Use when implementation is done and the branch must land.
seat: writer
origin: authored fresh for Dispatch (no source text; roster intent per prose-skills.md)
---

# Finishing a Development Branch

Close a branch cleanly: green gate, faithful diff, reviewed merge, tidy tail.

1. Run the gate. Tests, typecheck, and lint pass on the final tree; fix red first, never merge around it.
2. Review the diff. Read every hunk against the spec: all asked behaviour present, no unasked behaviour riding along, no stray files. Fold review findings in before merging.
3. Write the record. The commit message states what changed and why, plus the ticket or spec it closes; future readers orient from it.
4. Merge and confirm. Merge through the project's sanctioned path; confirm the tree builds and the gate holds on the other side.
5. Tidy the tail. Delete the branch, close or update the tickets it resolves, and hand off deferred finds as new tickets — never silently.
