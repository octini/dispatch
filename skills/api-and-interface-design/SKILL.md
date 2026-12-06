---
name: api-and-interface-design
description: Design interface contracts before code — consumers, shapes, errors, compatibility. Use when adding or changing any interface producers and consumers share.
seat: writer
origin: authored fresh for Dispatch (no source text; roster intent per prose-skills.md)
---

# Interface Design

Design the contract before the code: names, shapes, errors, and edges, agreed with consumers first.

1. Name the consumers. List who calls the interface and what each needs; unwatched consumers break first.
2. Write the contract first. Shapes, required and optional fields, error cases, and boundary behaviour — on paper before implementation. A field's meaning never changes silently; new meaning gets a new field.
3. Grow only additively. Add optional fields, never repurpose or remove; old callers keep working while new ones adopt. Breaking moves ride a deliberate migration with both forms live meanwhile.
4. Fix the errors. Every failure mode maps to one documented error; callers handle errors by kind, never by parsing messages.
5. Review with consumers. Walk the contract past at least one caller before building; adjust wording until a stranger reads it right.
