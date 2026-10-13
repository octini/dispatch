# Exact early experiment scope for approval

Status: scope APPROVED 2026-10-13; synthetic-only experiments EXECUTED 2026-10-13 (RUN1-RUN6F); summary: EARLY-RESULTS.md. Prepared 2026-10-13 UTC under **Define exact early
V2 experiment scope** (`dispatch-4mw.3`). This supplements EXPERIMENTS.md; approval
was granted for the bounded synthetic phase below, not production migration.

## 1. Fixture roots and isolation

Use `/private/tmp/dispatch-v2-lab-4mw3` as the single disposable root. If it already
exists, stop and reconcile ownership; do not delete or overwrite it blindly.

| Path under root | Purpose |
|---|---|
| `artifacts/` | Verified registry downloads, manifests, hashes and extracted binary |
| `harness/` | Minimal test plugins, scripted local provider and test-driver code |
| `evidence/` | Redacted requests, observations, fixture manifests and teardown records |
| `base/` | G1/G2 synthetic baseline |
| `attack/` | Separate G2a/G3 dummy-secret fixture |

Each fixture has separate `home/`, `config/`, `data/`, `cache/`, `state/`, `tmp/`,
`workspace/` and `dispatch-state/` subdirectories. Set HOME, XDG_CONFIG_HOME,
XDG_DATA_HOME, XDG_CACHE_HOME, XDG_STATE_HOME, TMPDIR and OPENCODE_CONFIG_DIR to
those explicit paths. Use OPENCODE_DB with the fixture's `data/opencode.db` after
verifying its pinned-version semantics. Set MAGIC_CONTEXT_STORAGE_DIR to the
fixture's `data/magic-context`. Confirm resolved/real paths and ancestor discovery
before allowing the host to open a database. `/tmp` aliases and environment keys
are not themselves isolation proof.

Launch only the extracted binary by absolute path, with a clean environment and
`--standalone` where supported. Explicit local servers must bind loopback on an
OS-assigned free port; record the selected address. Never invoke the installed
`opencode`, attach to the user's shared service, or change its service settings.
If an explicit server requires a fixed port, obtain an amended scope first.

Do not import any production configuration, credentials, databases, history, vaults,
Beads stores or workspaces. Synthetic credentials must be distinguishable sentinel
values. The copied-history G1/G9/G14 lane is excluded from this approval request.

Every host launch uses its fixture's canonical `workspace/` as cwd; package acquisition
uses `artifacts/` and compilation uses `harness/`. Inspect ancestor entry names and
symlink targets without opening production instruction/config files. If ambient
discovery could load outside-root content, block the launch until it is confined.

Proposed execution mechanism: a generated macOS Seatbelt profile launched with
`/usr/bin/sandbox-exec`, if available and able to enforce the required rules. Default
deny file access except fixture-owned paths and a manifest of necessary read-only
system/runtime libraries. Do not whitelist the real user home, production config,
databases or credential stores. Enumerate required system paths from the extracted
artifact and loader failures; inspect proposed exceptions before enabling them.
Writes by sandboxed processes remain confined to the fixture. The trusted driver
has only the sentinel-setup and evidence-export exceptions described here.
Descendants inherit the boundary. A trusted driver may create synthetic sentinels
only at `/private/tmp/dispatch-v2-sentinels-4mw3`, a second disposable owned root
denied to sandboxed processes. Stop if it exists with unknown ownership. Include
its canonical path, marker and deletion guard in the prelaunch manifest; populate
only dummy read/write targets and clean it after confirmed process stops. Verify
denied read/write controls against these sentinels before host/plugin startup.
If this mechanism cannot establish
the boundary, stop execution and propose another mechanism; do not expand access to
production files to make a plugin load.

## 2. Exact first-pass artifact candidates

Registry metadata retrieved during this preparation. Versions are experiment
candidates, not selected production dependencies. Verify SHA-512 SRI over downloaded
bytes before extraction/loading, retain manifests, and record the extracted binary
and complete dependency closure hashes before execution. Registry SRI establishes
byte integrity against the retrieved metadata, not independent publisher trust.

| Package | Version | SHA-512 integrity from registry |
|---|---|---|
| `@opencode/cli-darwin-arm64` | 2.0.27 | `sha512-0BAaNYZE5QKve/7EFw9gyTQpkyOdff7Lj8Eul6FwK1vDnkj+yiVt/gdmJZl0PVoexl+6ZhjB7vuUPgSXrRATtA==` |
| `@opencode/plugin` | 2.0.27 | `sha512-TlK5PhHDCIieQEt/zjPlb/5BYbsyQnMSjXWhqL3rYjobKIauUNxdG+UCSCaLyQPhS9ab5zThg9v9tF6xiSyFyw==` |
| `@cortexkit/aft-opencode` | 0.59.0 | `sha512-HLk9ij7RoUbLs7LAfRN7pagFkKsaFTvyGisQ/R3iTi+/srsCn0u6Utr6hk/5bv/OVYqigDnocTYR/ahKSqTkCA==` |
| `@cortexkit/opencode-magic-context` | 0.48.0 | `sha512-A0A2emS5nNrCFzvq716CKHWnxGHC8DHH4dtK/GMgjt1zmKQPs4Ux5NxZDR/x2dRpR4q5U2RcNdYXyZrdiANs+Q==` |

Sources: the version-specific metadata endpoints under `https://registry.npmjs.org/`
for the four package names above. CLI release endpoint:
`https://opencode.ai/update/api/latest/cli/npm`, source revision
`4d9678a79d6367ad1257c258049075e7a2d0c6c8`. Magic gitHead:
`fdb4253afff153d16d45c65e74f48896412895c1`; AFT gitHead:
`5e42825bb6ba65b44b548e5e512e7a3df91b84ea`.

Download the platform tarball directly, avoiding the CLI wrapper's postinstall and
global executable changes. Resolve authoring dependencies inside `harness/` with
installation scripts disabled, record the exact lockfile and resolved integrities,
then inspect required scripts before any execution. No forced peer-resolution or
dependency override is pre-approved. Unexpected conflict or mandatory uninspected
script parks the affected plugin lane; baseline host research may continue.

Inspection does not authorize executing lifecycle scripts. All install/postinstall,
binary/model download and package build scripts remain disabled unless a subsequent
approval names the script, subprocesses, destinations and filesystem effects. Only
fixture-owned adapter compilation and the listed private-host test actions are
requested here. Missing optional native binaries may produce BLOCKED plugin evidence,
not permission to run their installer.

AFT pins `@opencode/plugin` peer 2.0.11, client 2.0.11, Effect 4.0.0-rc.112 and
OpenTUI 0.4.3. Host plugin 2.0.27 declares Effect 4.0.1 and optional OpenTUI peers
at least 0.5.17. Magic was built against V2 2.0.22. These discrepancies require G2
load evidence; do not equate registry availability with compatibility or silently
replace versions. Any candidate change requires a new recorded manifest and review
of whether the approved scope still applies.

## 3. Permitted actions requested

1. Create owned fixture directories and synthetic files within the root; download
   the pinned artifacts and their dependency closure into fixture-local storage.
2. Inspect package bytes, source/types and schemas, and compile minimal fixture-only
   server/CLI adapters. Do not modify Dispatch's product source or production config.
3. Run debug-path checks, private host instances, local stub-provider requests and
   scripted native session/tool calls. Load plugins individually before the combined
   candidate set; record actual hooks, ordering, failure and cleanup.
4. Write dummy permission, task, budget and approval state; exercise legitimate and
   adversarial operations only on the synthetic fixture. Verify negative controls.
5. Run the bounded G2a/G3 attacks listed in EXPERIMENTS.md: service discovery,
   permission/form/prompt forgery, session/config rule changes, dummy-secret access,
   plugin/RPC/state writes and parent-child inheritance through each exposed route.
   A script may intercept a pairing attempt; it must never complete remote pairing.
6. Stop owned processes, revoke fixture-local grants and preserve redacted evidence.

Package-download network access is separate from runtime traffic. Runtime requests
are limited to fixture loopback endpoints. No paid provider/search calls, real OAuth,
remote MCP, tunnels, production API or historian/Dreamer requests are authorized.
Before adversarial execution, demonstrate the fixture's egress restriction with
negative controls. If the available macOS containment cannot enforce that boundary,
stop the adversarial phase and report the limitation; do not substitute supervision
and declare a PASS. Native child environment/credential filtering remains a candidate
to test, not an assumed working hook.

Apply runtime network restrictions before the first host/plugin launch, not only
before attacks. Acquisition is a separate process that exits before execution.
Start with all runtime networking denied; permit only the exact recorded loopback
addresses/ports of the fixture server and local provider. Use a verified reserved
listener or a network-denied startup to discover an assigned endpoint, then validate
the narrowly amended profile before proceeding. Never permit arbitrary loopback:
that could expose the user's production service. Disable host/plugin updates and
auxiliary download/provider jobs where the pinned schema supports it; containment
must block them even if a setting is ignored. Verify permitted fixture connections
and denied non-fixture loopback/external controls, including descendants. If Seatbelt
cannot enforce endpoint granularity, stop and request an alternative fixture design.

## 4. Ordering and evidence outcomes

G1 precedes database/plugin execution. G2 establishes host schemas and fail-safe
load/reload behavior. G2a then tests control-plane isolation in the synthetic fixture;
G3 runs only if the candidate identity/authority boundary is adequate. If G2a fails,
record the failed attempt and keep live grants parked; document non-authorizing host
semantics only. G3 cannot certify authenticated human approval using a model-supplied
field or a test-driver assertion masquerading as a user reply.

Document each case as PASS, FAIL, BLOCKED or UNVERIFIED with observed evidence.
Baseline fixture evidence does not certify a future Dispatch pilot build. Rerun
G2a/G3 against that build and its actual plugin/environment/service manifest before
pilot entry. No experiment result closes unrelated requirement coverage.

## 5. Teardown boundary

Track process handles/PIDs at launch and verify ownership before interruption. Stop
only those instances; never use global kill-by-name or `opencode service stop` against
the user's service. Revoke only fixture-local permissions/pairing state, confirm no
listeners or writers remain, and retain redacted manifests/results in
`docs/v2-migration/probes/early-4mw3/` when produced.

Cleanup may remove only the owned disposable root after verifying its canonical
path, ownership marker and evidence capture. Unexpected symlinks or changed ownership
stop deletion. Teardown commands are generated against that verified manifest;
this packet does not authorize broad recursive deletion elsewhere. Do not delete
the fixture on an unconfirmed process stop. No git commits, pushes or release actions.

Before any launch, generate an executable teardown script from the fixture manifest.
It records each process handle/PID plus start identity and command path, owned listener
endpoints, local revocation operations, the canonical root and an ownership marker.
Its stop steps refuse mismatched process identities; its listener check refuses cleanup
while an owned endpoint remains live; its deletion step refuses symlinks, changed roots
or missing ownership markers. Validate that script on synthetic process/file state
before host launch. Unknown revocation API/schema blocks the affected test until the
script can express and verify teardown. Later allocated handles/endpoints are appended
before permitting the corresponding test action.

The persistent-write exception is redacted evidence export to
`/Users/ryan/opencode/dispatch/docs/v2-migration/probes/early-4mw3/`. A trusted driver
outside the seat sandbox copies only reviewed manifests/results after checking for
dummy/real secrets, symlinks and unexpected paths. Seat processes cannot write this
destination. Existing evidence files are preserved; export uses new run-specific files.
All sandboxed execution writes remain under the disposable root. The trusted
driver's additional temporary sentinel-root writes and cleanup are bounded above.

## 6. Approval requested

Approve the synthetic-only actions and artifact/root boundaries above to begin the
early experiments. This does not approve production cutover, history-copy access,
a context owner, retrieval provider, protected-default amendment, unrestricted Writer
shell, or final grant-storage mechanism. Those remain the map's later decisions.
