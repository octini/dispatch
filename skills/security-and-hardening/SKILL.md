---
name: security-and-hardening
description: Review changes against threat classes, then harden what surfaces. Use when touching trust boundaries, inputs, secrets, permissions, or external data.
seat: writer
origin: authored fresh for Dispatch (no source text; roster intent per prose-skills.md)
---

# Security and Hardening

Review the change for the threat classes below, then harden what the review surfaces. Evidence first: quote the risky lines beside each finding.

Threat classes: untrusted input reaching commands, queries, or paths; missing checks at trust boundaries; secrets in logs, snapshots, or committed files; over-broad permissions and default-allow rules; unchecked parsing of external data.

1. Trace untrusted input. Follow every outside value to its sink; validate shape and range at the boundary, reject the rest with a documented error.
2. Guard the boundaries. Authentication and authorization checks live at each trust crossing, not one layer up; test the denied path, not only the allowed one.
3. Redact and isolate secrets. Secrets stay in the environment, never in prose, logs, or snapshots; quote only the lines that carry the signal, with values masked.
4. Narrow permissions. Least privilege per seat and per tool; default-allow becomes default-deny with explicit grants.
5. Parse defensively. External data parses against a strict shape; unknown fields drop, oversized inputs refuse, failures close the path loudly.
