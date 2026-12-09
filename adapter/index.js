// Live adapter — Dispatch V2 plugin load path for the isolated live root.
// Authority: PILOT-RUNBOOK §2 step 3 + EARLY-4MW3-RUN14A fixture pattern
// bridging the opencode hook surface to DispatchHostContext. The repo
// build (dist/v2/) is dependency-free by design (src/v2/plugin.ts: real
// @opencode/plugin binding happens in this wrapper's place), so the
// distributable form is this package dir, registered via local-path
// {"package": dir}. Stable id: `dispatch` (DISPATCH_PLUGIN_ID,
// server-package.js). Values never read/logged; decision log records kinds
// only. Repo-sourced: adapter/index.js is the source of truth; deploys copy it to <root>/deps/dispatch-adapter/index.js.
//
// RUN17B durability fix (dispatch-tg1): the four registries are module-level
// singletons, restored once from data/dispatch-state.json at first setup.
// Every setup shares the same instances, so tool handlers and persistence
// always observe the same state. Persistence serializes the shared registries
// on every trigger (no setup-epoch gate on the data) and each registered tool
// execute is wrapped to persist after the mutation — the dist execute handlers
// never log, so the before-hook persist alone only ever snapshots
// pre-mutation state and the host execute.after hook cannot be relied on for
// the post-mutation write.
//
// dispatch-90x blindness fix (2.4.4): the host re-imports this module per
// setup (every observed setup logs epoch 1; host events fan out to several
// listeners), so bare module scope is a FRESH isolate per setup, not shared
// state. Two consequences observed live (23:15 leg-2 window): the approve
// tool's instance holds A1 while the writer-edit evaluate hook runs in an
// isolate that never saw it (G3-NO-APPROVAL ×3), and stale isolates persist
// older snapshots over newer ones (host.event persists with intents 1 /
// approvals 0 AFTER tool persists with intents 2 / approvals 1). Fix:
// (a) singletons + epoch/flags anchored on globalThis, so same-process
// re-imports reuse them; (b) every persist is read-modify-write (union the
// file into memory first, so a stale isolate can never clobber a newer
// snapshot); (c) the permission.evaluate hook re-syncs grants from the file
// before gated (edit/write/patch) decisions, so an approval persisted by any
// isolate is visible to every isolate. Values still never logged.
import { Plugin } from "@opencode/plugin"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineDispatchPlugin } from "../dispatch-dist/plugin.js"
import { DISPATCH_PLUGIN_ID } from "../dispatch-dist/server-package.js"
import { DelegationRegistry } from "../dispatch-dist/delegation.js"
import { BeadOperationLedger } from "../dispatch-dist/beads.js"
import { CouncilRegistry } from "../dispatch-dist/review.js"
import { MemoryGrantRegistry } from "../dispatch-dist/task-registry.js"
import { SddRegistry } from "../dispatch-dist/sdd.js"
import { resolveByokGrantsFromConfig } from "../dispatch-dist/retrieval-tools.js"

// dispatch-92j parameterization: the root derives from this file's own
// location (deployed at <root>/deps/dispatch-adapter/index.js, so two
// levels up is the root). Replaces the hardcoded 244-root absolute path —
// a fresh root at any path binds its own record.
const PILOT_ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/\/+$/, "")
const STATE_FILE = path.join(PILOT_ROOT, "data", "dispatch-state.json")

// Shared singletons: one instance per registry per host process. Anchored on
// globalThis (not bare module scope) so a host module re-import in the same
// process reuses them instead of forking split-brain state. Cross-process
// isolates still diverge in memory; the file merge below converges them.
const ANCHOR_KEY = "__dispatchAdapter"
function adapterAnchor() {
  const g = globalThis
  const existing = g[ANCHOR_KEY]
  if (existing !== undefined && existing !== null && typeof existing === "object") {
    return existing
  }
  const fresh = {
    grants: new MemoryGrantRegistry(),
    delegation: new DelegationRegistry(),
    beads: new BeadOperationLedger(),
    council: new CouncilRegistry(),
    sdd: new SddRegistry(),
    runner: createBeadsRunner(),
    locks: createBeadsIssueLocks(),
    restoredOnce: false,
    persistCount: 0,
    persistActive: false,
    setupEpoch: 0,
    activeEventController: null,
  }
  fresh.services = {
    delegation: fresh.delegation,
    beads: fresh.beads,
    council: fresh.council,
    grants: fresh.grants,
    sdd: fresh.sdd,
  }
  g[ANCHOR_KEY] = fresh
  return fresh
}
const anchored = adapterAnchor()
const sharedGrants = anchored.grants
const sharedDelegation = anchored.delegation
const sharedBeads = anchored.beads
const sharedCouncil = anchored.council
const sharedSdd = anchored.sdd
const sharedServices = anchored.services
const sharedRunner = anchored.runner
const sharedLocks = anchored.locks
// dispatch-sk9 Stage C: previous-epoch setup health (the REAL BQ8 signal).
// Initial healthy (no failure observed); the setup wrapper below flips it.
let priorSetupFailed = false

function readStateFile() {
  try {
    if (!fs.existsSync(STATE_FILE)) return null
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"))
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null
    return parsed
  } catch {
    return null
  }
}

// Union file grants into memory (sticky consumed/revoked). Returns the count
// of approval ids the file contributed that memory lacked.
function mergeGrantsFromSnapshot(fileGrants) {
  if (fileGrants === null || fileGrants === undefined || typeof fileGrants !== "object") return 0
  if (!Array.isArray(fileGrants.records)) return 0
  const mem = new Map(sharedGrants.snapshot().records.map((r) => [r.approvalId, r]))
  let added = 0
  for (const f of fileGrants.records) {
    if (f === null || typeof f !== "object" || typeof f.approvalId !== "string") continue
    const m = mem.get(f.approvalId)
    if (m === undefined) {
      mem.set(f.approvalId, {
        approvalId: f.approvalId,
        action: typeof f.action === "string" ? f.action : "edit",
        resources: Array.isArray(f.resources) ? [...f.resources] : [],
        issuedBy: f.issuedBy === "user" ? "user" : "dispatcher",
        issuedAt: typeof f.issuedAt === "string" ? f.issuedAt : new Date().toISOString(),
        expiresAt: typeof f.expiresAt === "string" ? f.expiresAt : undefined,
        consumedAt: typeof f.consumedAt === "string" ? f.consumedAt : undefined,
        revokedAt: typeof f.revokedAt === "string" ? f.revokedAt : undefined,
        ...(typeof f.issuedSessionID === "string" ? { issuedSessionID: f.issuedSessionID } : {}),
        ...(typeof f.consumedBySessionID === "string" ? { consumedBySessionID: f.consumedBySessionID } : {}),
        ...(typeof f.revokedBySessionID === "string" ? { revokedBySessionID: f.revokedBySessionID } : {}),
      })
      added += 1
    } else {
      if (m.consumedAt === undefined && typeof f.consumedAt === "string") m.consumedAt = f.consumedAt
      if (m.revokedAt === undefined && typeof f.revokedAt === "string") m.revokedAt = f.revokedAt
      if (m.consumedBySessionID === undefined && typeof f.consumedBySessionID === "string") m.consumedBySessionID = f.consumedBySessionID
      if (m.revokedBySessionID === undefined && typeof f.revokedBySessionID === "string") m.revokedBySessionID = f.revokedBySessionID
      if (m.issuedSessionID === undefined && typeof f.issuedSessionID === "string") m.issuedSessionID = f.issuedSessionID
    }
  }
  sharedGrants.restore({ version: 1, records: [...mem.values()] })
  return added
}

// dispatch-b3h-fic: V1 executor mirrors. The runner/locks live here because
// dist/v2 is dependency-free by design and the V1 executor modules (pi-beads,
// src/beads/index) are not in the deployed closure — the adapter bridge is the
// chosen home (one-home tension recorded: the kernel defines the contract,
// the bridge owns the live binding so dist stays closed).
function beadsBoundOutput(text) {
  return text.length > 8000 ? `${text.slice(0, 8000)}…[truncated]` : text
}

// V1 realBdRunner mirror (pi-beads.ts:67-77): spawnSync("bd", args, { cwd,
// encoding: "utf-8", timeout: 15000 }); ok + out composed exactly as V1.
function createBeadsRunner() {
  return {
    run(args, cwd) {
      try {
        const r = spawnSync("bd", [...args], { cwd, encoding: "utf-8", timeout: 15000 })
        const out = `${String(r.stdout ?? "")}${r.stderr !== null && r.stderr !== undefined && String(r.stderr).length > 0 ? `\n${String(r.stderr)}` : ""}`
        return { ok: r.status === 0, out: beadsBoundOutput(out.trim()) }
      } catch {
        return { ok: false, out: "" }
      }
    },
  }
}

// V1 cwd mirror (pi-beads.ts ctx.cwd): every V1 runner call threads the
// live session root. The V2 tool context carries only sessionID, so the
// adapter resolves the per-session single base via the session lookup —
// workspaceRoot is only the last-resort fallback (the binding keeps cwd:
// workspaceRoot; the tool side falls back to it when this resolves
// undefined).
// __BEADS_CWD_FOR_BEGIN__
function beadsLocationBaseFrom(location) {
  if (typeof location === "string" && location.length > 0) return location
  if (location !== null && typeof location === "object" && !Array.isArray(location)) {
    const base = location.directory ?? location.path ?? location.location
    if (typeof base === "string" && base.length > 0) return base
  }
  return undefined
}
function beadsResolveLocationDir(location, subpath) {
  const base = beadsLocationBaseFrom(location)
  if (base === undefined || !path.isAbsolute(base)) return undefined
  try {
    const sub = typeof subpath === "string" && subpath.length > 0 ? subpath : undefined
    if (sub !== undefined && path.isAbsolute(sub)) return sub
    const combined = sub === undefined ? base : path.resolve(base, sub)
    return path.isAbsolute(combined) ? combined : undefined
  } catch {
    return undefined
  }
}
// Per-session cwd resolver: resolves the calling session's directory via
// the already-wired session lookup, exactly as the adapter's own getSession
// mapping does (info.directory ?? info.path, then
// resolveLocationDir(info.location, info.subpath), then the info.info
// fallback). Returns the resolved absolute directory, or undefined on any
// failure (unknown session, missing lookup, unresolvable location); the
// tool side falls back to the bound cwd there. Exported for tests (same
// pattern as the exported mergeDelegationSnapshots).
export function createBeadsCwdFor(ctx) {
  return async (sessionID) => {
    try {
      if (typeof sessionID !== "string" || sessionID.length === 0) return undefined
      if (ctx === null || ctx === undefined || typeof ctx.session?.get !== "function") return undefined
      const info = await ctx.session.get({ sessionID })
      if (info === undefined || info === null) return undefined
      // Defensive: the host should return absolute session directories — a
      // non-absolute info.directory/info.path falls through to the
      // location/subpath resolution and the info.info fallback, then undefined.
      const rawDirectory = info.directory ?? info.path
      let directory =
        typeof rawDirectory === "string" && rawDirectory.length > 0 && path.isAbsolute(rawDirectory)
          ? rawDirectory
          : beadsResolveLocationDir(info.location, info.subpath)
      if (directory === undefined && info.info !== null && typeof info.info === "object" && !Array.isArray(info.info)) {
        directory = beadsResolveLocationDir(info.info.location, info.info.subpath ?? info.subpath)
      }
      return typeof directory === "string" && directory.length > 0 ? directory : undefined
    } catch {
      return undefined
    }
  }
}
// __BEADS_CWD_FOR_END__

// V1 createIssueLocks mirror (src/beads/index.ts:248-278), anchored
// per-process on the adapter anchor: coordination-only, best-effort across
// processes, same class as the registries. TTL VALUE = 30000ms (LOCK_TTL_MS,
// PINNED 30s user-worded 2026-09-28). LOCK_DOMAIN_RECORD: cross-process
// authority is the bd tracker's own atomic claim semantics (verify-first,
// claim-if-unowned host-tool semantics); this in-process lock never claims
// cross-process authority and never substitutes for a live re-read.
function createBeadsIssueLocks() {
  const heldAt = new Map()
  return {
    tryAcquire(id, nowMs = Date.now(), ttlMs) {
      const at = heldAt.get(id)
      if (at !== undefined) {
        if (ttlMs !== undefined && nowMs - at >= ttlMs) {
          heldAt.set(id, nowMs)
          return true
        }
        return false
      }
      heldAt.set(id, nowMs)
      return true
    },
    release(id) {
      heldAt.delete(id)
    },
    held(id) {
      return heldAt.has(id)
    },
    releaseIfExpired(id, nowMs, ttlMs) {
      const at = heldAt.get(id)
      if (at === undefined) return false
      if (nowMs - at < ttlMs) return false
      heldAt.delete(id)
      return true
    },
  }
}

function sessionRank(s) {
  if (s.state === "completed" || s.state === "cancelled" || s.state === "rolled-over") return 3
  if (s.state === "active" && s.progressRecorded === true) return 2
  return 1
}

function intentRank(state) {
  if (state === "completed" || state === "cancelled" || state === "crashed") return 3
  if (state === "active") return 2
  return 1
}

// Union intent winner: higher lifecycle rank wins; defined ids and the max
// round count survive regardless of side.
function mergeIntent(m, f) {
  const winner = intentRank(f.state) > intentRank(m.state) ? f : m
  const other = winner === f ? m : f
  return {
    ...winner,
    envelope: { ...((winner.envelope ?? other.envelope) || {}) },
    parentSessionID:
      winner.parentSessionID !== undefined ? winner.parentSessionID : other.parentSessionID,
    childSessionID:
      winner.childSessionID !== undefined ? winner.childSessionID : other.childSessionID,
    rounds: Math.max(m.rounds ?? 0, f.rounds ?? 0),
    lastOutcome: winner.lastOutcome !== undefined ? winner.lastOutcome : other.lastOutcome,
  }
}

// Rank helpers for the repair counters (F3-SD-12, Stage C): the count
// itself is the rank — higher count wins, so an exhausted budget (>= 2)
// always outranks a live one and never rolls back.
function repairCountRank(count) {
  return typeof count === "number" && Number.isInteger(count) && count >= 0 ? count : 0
}

// Union delegation snapshots by id (never roll a lifecycle back, never drop
// an intent). Pure: no singletons, no I/O — the exported unit under test
// (dispatch-4sk Stage C). Sessions/intents merge by lifecycle rank; crash
// attempts and repair counters merge higher-count-wins (exhausted wins);
// integration findings union. Returns the merged snapshot plus the count of
// session/intent ids the file contributed (counter upgrades never count).
export function mergeDelegationSnapshots(memDelegation, fileDelegation) {
  const mem = memDelegation !== null && typeof memDelegation === "object" ? memDelegation : {}
  const file = fileDelegation !== null && typeof fileDelegation === "object" ? fileDelegation : {}
  let added = 0
  const sessions = new Map(((mem.sessions ?? [])).map((s) => [s.hostSessionId, s]))
  for (const f of file.sessions ?? []) {
    if (f === null || typeof f !== "object" || typeof f.hostSessionId !== "string") continue
    const m = sessions.get(f.hostSessionId)
    if (m === undefined) {
      sessions.set(f.hostSessionId, f)
      added += 1
    } else if (sessionRank(f) > sessionRank(m)) {
      sessions.set(f.hostSessionId, f)
    } else if (sessionRank(f) === sessionRank(m) && m.progressRecorded !== true && f.progressRecorded === true) {
      sessions.set(f.hostSessionId, { ...m, progressRecorded: true })
    }
  }
  const intents = new Map(((mem.intents ?? [])).map((i) => [i.delegationId, i]))
  for (const f of file.intents ?? []) {
    if (f === null || typeof f !== "object" || typeof f.delegationId !== "string") continue
    const m = intents.get(f.delegationId)
    if (m === undefined) {
      intents.set(f.delegationId, f)
      added += 1
    } else {
      intents.set(f.delegationId, mergeIntent(m, f))
    }
  }
  const attempts = { ...(mem.crashAttempts ?? {}) }
  const fileAttempts =
    file.crashAttempts !== null && typeof file.crashAttempts === "object" ? file.crashAttempts : {}
  for (const [task, count] of Object.entries(fileAttempts)) {
    if (typeof count === "number" && Number.isInteger(count) && count > (attempts[task] ?? 0)) {
      attempts[task] = count
    }
  }
  const repairCycles = { ...(mem.repairCycles ?? {}) }
  const fileRepairs =
    file.repairCycles !== null && typeof file.repairCycles === "object" ? file.repairCycles : {}
  for (const [task, count] of Object.entries(fileRepairs)) {
    if (
      typeof count === "number" &&
      Number.isInteger(count) &&
      count >= 0 &&
      count > repairCountRank(repairCycles[task])
    ) {
      repairCycles[task] = count
    }
  }
  const integrationRepairs = {}
  for (const [task, state] of Object.entries(mem.integrationRepairs ?? {})) {
    if (state !== null && typeof state === "object") {
      integrationRepairs[task] = {
        repairs: repairCountRank(state.repairs),
        findings: Array.isArray(state.findings)
          ? state.findings.filter((f) => typeof f === "string" && f.length > 0)
          : [],
      }
    }
  }
  const fileIntegration =
    file.integrationRepairs !== null && typeof file.integrationRepairs === "object"
      ? file.integrationRepairs
      : {}
  for (const [task, state] of Object.entries(fileIntegration)) {
    if (state === null || typeof state !== "object") continue
    if (typeof state.repairs !== "number" || !Number.isInteger(state.repairs) || state.repairs < 0) {
      continue
    }
    const current = integrationRepairs[task] ?? { repairs: 0, findings: [] }
    const union = [...current.findings]
    for (const finding of Array.isArray(state.findings) ? state.findings : []) {
      if (typeof finding === "string" && finding.length > 0 && !union.includes(finding)) {
        union.push(finding)
      }
    }
    integrationRepairs[task] = { repairs: Math.max(current.repairs, state.repairs), findings: union }
  }
  return {
    snapshot: {
      version: 1,
      sessions: [...sessions.values()],
      crashAttempts: attempts,
      intents: [...intents.values()],
      repairCycles,
      integrationRepairs,
    },
    gained: added,
  }
}

// Union the state file into the shared delegation registry (never a blind
// overwrite). Restore is fail-closed: a malformed merge throws before
// memory is touched, and syncFromFile logs it.
function mergeDelegationFromSnapshot(fileDelegation) {
  if (fileDelegation === null || fileDelegation === undefined || typeof fileDelegation !== "object") {
    return 0
  }
  const { snapshot, gained } = mergeDelegationSnapshots(sharedDelegation.snapshot(), fileDelegation)
  sharedDelegation.restore(snapshot)
  return gained
}

// Union bead operations (recorded evidence wins over "uncertain").
function mergeBeadsFromSnapshot(fileBeads) {
  if (fileBeads === null || fileBeads === undefined || typeof fileBeads !== "object") return 0
  const ops = { ...sharedBeads.snapshot().operations }
  let added = 0
  const fileOps =
    fileBeads.operations !== null && typeof fileBeads.operations === "object" ? fileBeads.operations : {}
  for (const [id, outcome] of Object.entries(fileOps)) {
    if (!(id in ops)) {
      ops[id] = outcome
      added += 1
    } else if (ops[id] === "uncertain" && outcome !== "uncertain") {
      ops[id] = outcome
    }
  }
  sharedBeads.restore({ version: 1, operations: ops })
  return added
}

// Union council verdicts by case@revision.
function mergeCouncilFromSnapshot(fileCouncil) {
  if (fileCouncil === null || fileCouncil === undefined || typeof fileCouncil !== "object") return 0
  if (!Array.isArray(fileCouncil.verdicts)) return 0
  const byKey = new Map(
    sharedCouncil.snapshot().verdicts.map((v) => [`${v.caseId}@${v.artifactRevision}`, v]),
  )
  let added = 0
  for (const v of fileCouncil.verdicts) {
    if (v === null || typeof v !== "object") continue
    const key = `${v.caseId}@${v.artifactRevision}`
    if (!byKey.has(key)) {
      byKey.set(key, v)
      added += 1
    }
  }
  sharedCouncil.restore({ version: 1, verdicts: [...byKey.values()] })
  return added
}

function deviationRank(status) {
  if (status === "user-arbitrated-material" || status === "user-arbitrated-nonmaterial") return 4
  if (status === "adjudicated-material" || status === "adjudicated-nonmaterial") return 3
  if (status === "contested") return 2
  return 1
}

function parkRank(p) {
  if (p.escalated === true) return 3
  if (p.clearedAt !== undefined) return 2
  return 1
}

// F3: authorization ordering advances (review-completed > authorization-
// recorded) and compacts advance on promotion (promoted > not) — both
// mutate after record time, so first-writer-wins would regress them.
function authorizationRank(a) {
  return a.status === "review-completed" ? 2 : 1
}

function compactRank(c) {
  return c.promotion !== undefined ? 2 : 1
}

// Union two SDD snapshots by record id (never roll a lifecycle back, never
// drop a record). Pure: no singletons, no I/O — the exported unit under
// test (dispatch-4sk F3 stale-isolate scenario). Deviations, parks,
// authorizations, and compacts merge by lifecycle rank; conflicts, impact
// checks, acceptances, and pointers are append-only evidence —
// first-writer-wins per id, like council verdicts.
export function mergeSddSnapshots(memSdd, fileSdd) {
  const mem = memSdd !== null && typeof memSdd === "object" ? memSdd : {}
  const file = fileSdd !== null && typeof fileSdd === "object" ? fileSdd : {}
  let added = 0
  const mergeRanked = (memList, fileList, key, rank, arr) => {
    const byId = new Map((memList ?? []).map((r) => [r?.[key], r]))
    for (const f of fileList ?? []) {
      if (f === null || typeof f !== "object" || typeof f[key] !== "string") continue
      const m = byId.get(f[key])
      if (m === undefined) {
        byId.set(f[key], f)
        added += 1
      } else if (rank(f) > rank(m)) {
        byId.set(f[key], f)
      }
    }
    arr.push(...byId.values())
  }
  const mergeNew = (memList, fileList, key, arr) => {
    const byId = new Map((memList ?? []).map((r) => [r?.[key], r]))
    for (const f of fileList ?? []) {
      if (f === null || typeof f !== "object" || typeof f[key] !== "string") continue
      if (!byId.has(f[key])) {
        byId.set(f[key], f)
        added += 1
      }
    }
    arr.push(...byId.values())
  }
  const deviations = []
  const parks = []
  const conflicts = []
  const impactChecks = []
  const acceptances = []
  const compacts = []
  const authorizations = []
  mergeRanked(mem.deviations, file.deviations, "id", (r) => deviationRank(r.status), deviations)
  mergeRanked(mem.parks, file.parks, "id", parkRank, parks)
  mergeNew(mem.conflicts, file.conflicts, "id", conflicts)
  mergeNew(mem.impactChecks, file.impactChecks, "id", impactChecks)
  mergeNew(mem.acceptances, file.acceptances, "id", acceptances)
  mergeRanked(mem.compacts, file.compacts, "id", compactRank, compacts)
  mergeRanked(mem.authorizations, file.authorizations, "id", authorizationRank, authorizations)
  const pointers = new Map(((mem.pointers ?? [])).map((q) => [q?.revisionId, q]))
  for (const f of file.pointers ?? []) {
    if (f === null || typeof f !== "object" || typeof f.revisionId !== "string") continue
    if (!pointers.has(f.revisionId)) {
      pointers.set(f.revisionId, f)
      added += 1
    }
  }
  return {
    snapshot: {
      version: 1,
      deviations,
      parks,
      conflicts,
      impactChecks,
      acceptances,
      pointers: [...pointers.values()],
      compacts,
      authorizations,
    },
    gained: added,
  }
}

// Union the state file into the shared SDD registry (never a blind
// overwrite). Restore is fail-closed: a malformed merge throws before
// memory is touched, and syncFromFile logs it.
function mergeSddFromSnapshot(fileSdd) {
  if (fileSdd === null || fileSdd === undefined || typeof fileSdd !== "object") return 0
  const { snapshot, gained } = mergeSddSnapshots(sharedSdd.snapshot(), fileSdd)
  sharedSdd.restore(snapshot)
  return gained
}

// Converge memory with the state file (union per registry, never a blind
// overwrite). Logs only when the file contributed ids memory lacked; per
// registry failures are logged, never thrown.
function syncFromFile(log, why) {
  const stored = readStateFile()
  if (stored === null) return
  let gained = 0
  try {
    gained += mergeGrantsFromSnapshot(stored.grants)
  } catch (err) {
    log("state.merge.failed", { name: "grants", reason: String(err instanceof Error ? err.message : err) })
  }
  try {
    gained += mergeDelegationFromSnapshot(stored.delegation)
  } catch (err) {
    log("state.merge.failed", {
      name: "delegation",
      reason: String(err instanceof Error ? err.message : err),
    })
  }
  try {
    gained += mergeBeadsFromSnapshot(stored.beads)
  } catch (err) {
    log("state.merge.failed", { name: "beads", reason: String(err instanceof Error ? err.message : err) })
  }
  try {
    gained += mergeCouncilFromSnapshot(stored.council)
  } catch (err) {
    log("state.merge.failed", { name: "council", reason: String(err instanceof Error ? err.message : err) })
  }
  try {
    gained += mergeSddFromSnapshot(stored.sdd)
  } catch (err) {
    log("state.merge.failed", { name: "sdd", reason: String(err instanceof Error ? err.message : err) })
  }
  if (gained > 0) {
    const counts = snapshotCounts()
    log("state.merge.applied", { reason: why, gained, ...counts })
  }
}

function restoreSharedOnce(log) {
  if (anchored.restoredOnce) {
    return
  }
  anchored.restoredOnce = true
  try {
    if (!fs.existsSync(STATE_FILE)) {
      log("state.missing", { file: STATE_FILE })
      return
    }
    const raw = fs.readFileSync(STATE_FILE, "utf8")
    const stored = JSON.parse(raw)
    const entries = [
      ["delegation", sharedDelegation, stored.delegation],
      ["beads", sharedBeads, stored.beads],
      ["council", sharedCouncil, stored.council],
      ["grants", sharedGrants, stored.grants],
      ["sdd", sharedSdd, stored.sdd],
    ]
    for (const [name, target, snap] of entries) {
      if (snap === undefined) {
        log("state.restore.skipped", { name, reason: "no snapshot for registry" })
        continue
      }
      try {
        target.restore(snap)
        log("state.restored", { name })
      } catch (err) {
        log("state.restore.failed", { name, reason: String(err instanceof Error ? err.message : err) })
      }
    }
    log("state.loaded", { file: STATE_FILE })
  } catch (err) {
    log("state.load.failed", { file: STATE_FILE, reason: String(err instanceof Error ? err.message : err) })
  }
}

function snapshotCounts() {
  let intents = -1
  let approvals = -1
  let operations = -1
  let verdicts = -1
  let sddRecords = -1
  try {
    intents = sharedDelegation.snapshot().intents.length
  } catch {
    /* count is best-effort; never throw persistence */
  }
  try {
    approvals = sharedGrants.snapshot().records.length
  } catch {
    /* best-effort */
  }
  try {
    operations = Object.keys(sharedBeads.snapshot().operations).length
  } catch {
    /* best-effort */
  }
  try {
    verdicts = sharedCouncil.snapshot().verdicts.length
  } catch {
    /* best-effort */
  }
  try {
    const snap = sharedSdd.snapshot()
    sddRecords =
      (snap.deviations ?? []).length +
      (snap.parks ?? []).length +
      (snap.conflicts ?? []).length +
      (snap.impactChecks ?? []).length +
      (snap.acceptances ?? []).length +
      (snap.pointers ?? []).length +
      (snap.compacts ?? []).length +
      (snap.authorizations ?? []).length
  } catch {
    /* best-effort */
  }
  return { intents, approvals, operations, verdicts, sddRecords }
}

// Read-modify-write snapshot of the SHARED registries. The file is unioned
// into memory first, so a stale isolate (restored before a newer persist)
// can never clobber newer records — it converges, then writes merged state.
// Never gated on setup epoch: every writer serializes the same instances.
// `log` is the per-setup file logger; `reason` names the trigger. Success
// logs state.persist.ok at a low rate (first write, every 20th, and every
// tool-mutation write); failure always logs state.persist.failed.
function persistShared(log, reason) {
  if (anchored.persistActive) {
    return
  }
  anchored.persistActive = true
  try {
    syncFromFile(log, `persist:${reason}`)
    const combined = {
      delegation: sharedDelegation.snapshot(),
      beads: sharedBeads.snapshot(),
      council: sharedCouncil.snapshot(),
      grants: sharedGrants.snapshot(),
      sdd: sharedSdd.snapshot(),
    }
    const tmp = `${STATE_FILE}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(combined))
    fs.renameSync(tmp, STATE_FILE)
    anchored.persistCount += 1
    const counts = snapshotCounts()
    if (anchored.persistCount === 1 || anchored.persistCount % 20 === 0 || reason.startsWith("tool:")) {
      log("state.persist.ok", { reason, ...counts })
    }
  } catch (err) {
    log("state.persist.failed", { reason: String(err instanceof Error ? err.message : err), trigger: reason })
  } finally {
    anchored.persistActive = false
  }
}

export default Plugin.define({
  id: "dispatch",
  async setup(ctx) {
    const opts = ctx.options ?? {}
    const logDir = String(opts.logDir ?? `${PILOT_ROOT}/tmp`)
    const tag = String(opts.tag ?? "pilot")
    const workspaceRoot = String(opts.workspaceRoot ?? `${PILOT_ROOT}/workspace`)
    const logFile = path.join(logDir, `dispatch-${tag}.jsonl`)
    const log = (kind, data) => {
      try {
        fs.appendFileSync(logFile, JSON.stringify({ t: new Date().toISOString(), tag, kind, data }) + "\n")
      } catch {
        /* pilot write failure is itself evidence; never throw */
      }
    }
    log("setup", { version: ctx.app?.version })
    try {
      const loc = ctx.location ?? {};
      const dir = typeof loc.directory === "string" ? loc.directory : "";
      const proj = loc.project ?? {};
      const pdir = typeof proj.directory === "string" ? proj.directory : "";
      const pcan = typeof proj.canonical === "string" ? proj.canonical : "";
      const segs = (s) => (typeof s === "string" && s.length > 0 ? s.split("/").filter((x) => x.length > 0).length : -1);
      log("setup.location.probe", {
        keys: Object.keys(loc),
        dirLen: dir.length,
        dirSegs: segs(dir),
        projKeys: Object.keys(proj),
        projDirLen: pdir.length,
        projDirSegs: segs(pdir),
        projCanLen: pcan.length,
        projCanSegs: segs(pcan),
        wsLen: workspaceRoot.length,
        cwdLen: (typeof process.cwd === "function" ? process.cwd().length : -1),
      });
    } catch { /* probe never blocks setup */ }
    anchored.setupEpoch += 1
    const myEpoch = anchored.setupEpoch
    if (anchored.activeEventController) {
      try {
        anchored.activeEventController.abort()
      } catch {
        /* abort must never throw setup */
      }
      log("setup.epoch.superseded", { epoch: myEpoch })
    }
    const myController = new AbortController()
    anchored.activeEventController = myController
    log("setup.epoch", { epoch: myEpoch })

    // Singletons: restore once per process; every setup shares the instances.
    // A re-setup must NOT re-restore (that would clobber live in-memory
    // mutations with the stale file), so later setups reuse state as-is.
    restoreSharedOnce(log)
    if (myEpoch !== anchored.setupEpoch) {
      log("state.restore.skipped", { name: "all", reason: "superseded-setup-reuses-shared" })
    }
    const persistState = (reason = "unknown") => persistShared(log, reason)
    // dispatch-43u Stage B retrieval bindings (live-owned threading — the
    // adapter owns the bindings, the plugin owns the kernels). (a) BYOK
    // grants: resolved from the live config's mcp.servers via
    // resolveByokGrantsFromConfig (entry present -> grant; entry env key
    // set in the live env -> key presence; parallel absent -> no grant).
    // (b) Standing allowlist: the plugin options'
    // retrievalStandingAllowlist (user-only edits; absent -> the gate
    // denies writer search/fetch until approvals thread through). (c)
    // approvedLookups: VERIFIED, not rebuilt — the shared delegation
    // registry below (services.delegation, the same singleton the tools
    // register into) carries envelopes with approvedLookups
    // (DelegationEnvelope.approvedLookups, validated at dispatch_delegate
    // input, registered, and carried across rollover). Kinds only in the
    // log — never values. (d) AGPL ship-gate: opts.agplReviewSigned
    // (boolean only; absent -> the plugin fail-closed default false).
    let retrievalBindings = undefined
    const agplReviewSigned = typeof opts.agplReviewSigned === "boolean" ? opts.agplReviewSigned : undefined
    try {
      const rawConfig = fs.readFileSync(path.join(PILOT_ROOT, "config", "opencode.json"), "utf8")
      const parsed = JSON.parse(rawConfig)
      const servers =
        parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) &&
        parsed.mcp !== null && typeof parsed.mcp === "object" && !Array.isArray(parsed.mcp) &&
        parsed.mcp.servers !== null && typeof parsed.mcp.servers === "object" && !Array.isArray(parsed.mcp.servers)
          ? parsed.mcp.servers
          : {}
      const resolved = resolveByokGrantsFromConfig(servers, process.env)
      const allowlistRaw = opts.retrievalStandingAllowlist
      const standingAllowlist = Array.isArray(allowlistRaw)
        ? allowlistRaw.filter((entry) => typeof entry === "string")
        : undefined
      retrievalBindings = {
        grants: resolved.grants,
        keyPresence: resolved.keyPresence,
        ...(standingAllowlist !== undefined ? { standingAllowlist } : {}),
      }
      log("retrieval.bindings", {
        grantTiers: Object.keys(resolved.grants),
        keyPresentTiers: Object.entries(resolved.keyPresence)
          .filter(([, present]) => present === true)
          .map(([tier]) => tier),
        standingCount: standingAllowlist === undefined ? -1 : standingAllowlist.length,
      })
    } catch (err) {
      log("retrieval.bindings.failed", { reason: String(err instanceof Error ? err.message : err) })
    }
    // dispatch-u2c Stage B (F12-WC-03 V2 path): the living-spec pointer the
    // per-request context hook injects as re-injection item 3. Same
    // placeholder the Pi-era prompt path uses (pi-entry LIVING_SPEC_POINTER)
    // — the F3 revision pin is downstream; the value is logged verbatim at
    // registration so the unpinned state stays visible.
    const LIVING_SPEC_POINTER = "dispatch-spec rev pending"
    // dispatch-92j updateSource threading (F6 Stage A config-data,
    // completed): the live config's plugin-options updateSource ({ repoUrl,
    // tag? }) rides the services into the kernel's drift check (startup
    // drift detection via the kernel instead of the manual-deploy no-op).
    // Absent or malformed reads as undefined — the manual-deploy posture is
    // unchanged. Shape only in the log — never values.
    const rawUpdateSource = opts.updateSource
    const updateSource =
      rawUpdateSource !== null &&
      typeof rawUpdateSource === "object" &&
      !Array.isArray(rawUpdateSource) &&
      typeof rawUpdateSource.repoUrl === "string" &&
      rawUpdateSource.repoUrl.length > 0
        ? {
            repoUrl: rawUpdateSource.repoUrl,
            ...(typeof rawUpdateSource.tag === "string" && rawUpdateSource.tag.length > 0
              ? { tag: rawUpdateSource.tag }
              : {}),
          }
        : undefined
    if (updateSource !== undefined) {
      log("update.source.bound", { tagBound: typeof updateSource.tag === "string" })
    }
    const services = {
      ...sharedServices,
      updateRoot: PILOT_ROOT,
      beadsRuntime: {
        runner: sharedRunner,
        cwd: workspaceRoot,
        cwdFor: createBeadsCwdFor(ctx),
        locks: sharedLocks,
      },
      updateHealthy: () => !priorSetupFailed,
      ...(retrievalBindings === undefined ? {} : { retrieval: retrievalBindings }),
      ...(agplReviewSigned === undefined ? {} : { agplReviewSigned }),
      ...(updateSource === undefined ? {} : { updateSource }),
      reinjection: { livingSpecPointer: LIVING_SPEC_POINTER },
    }
    let captured = null
    try {
      captured = defineDispatchPlugin((def) => def, sharedGrants, workspaceRoot, services)
    } catch (err) {
      log("exact.define.error", { message: String(err) })
      throw err
    }
    log("exact.define", {
      id: captured?.id ?? null,
      expectId: DISPATCH_PLUGIN_ID,
      idMatch: captured?.id === DISPATCH_PLUGIN_ID,
      hasSetup: typeof captured?.setup === "function",
    })
    if (!captured || captured.id !== DISPATCH_PLUGIN_ID || typeof captured.setup !== "function") {
      throw new Error("DISPATCH-ID-MISMATCH: entry did not produce the stable-ID definition")
    }

    // session.created enrichment (dispatch-fvd HIGH fix): the real host event
    // carries only sessionID/projectID/location/subpath/slug/model/version —
    // no agent/parentID/directory. Fill the missing fields from session.get
    // when available; never overwrite present fields; never log values; a
    // failed lookup forwards the original event untouched.
    const locationBaseFrom = (location) => {
      if (typeof location === "string" && location.length > 0) return location
      if (location !== null && typeof location === "object" && !Array.isArray(location)) {
        const base = location.directory ?? location.path ?? location.location
        if (typeof base === "string" && base.length > 0) return base
      }
      return undefined
    }
    const resolveLocationDir = (location, subpath) => {
      const base = locationBaseFrom(location)
      if (base === undefined || !path.isAbsolute(base)) return undefined
      try {
        const sub = typeof subpath === "string" && subpath.length > 0 ? subpath : undefined
        if (sub !== undefined && path.isAbsolute(sub)) return sub
        const combined = sub === undefined ? base : path.resolve(base, sub)
        return path.isAbsolute(combined) ? combined : undefined
      } catch {
        return undefined
      }
    }
    const enrichSessionCreatedData = async (data) => {
      try {
        if (data === null || typeof data !== "object" || Array.isArray(data)) return data
        const hasAgent = typeof data.agent === "string" && data.agent.length > 0
        const hasParent =
          (typeof data.parentID === "string" && data.parentID.length > 0) ||
          (typeof data.parentId === "string" && data.parentId.length > 0)
        const hasDirectory = typeof data.directory === "string" && data.directory.length > 0
        if (hasParent) return data
        if (hasAgent && hasDirectory) return data
        const sessionID = data.sessionID ?? data.sessionId
        if (typeof sessionID !== "string" || sessionID.length === 0) return data
        if (typeof ctx.session?.get !== "function") return data
        const info = await ctx.session.get({ sessionID })
        if (info === undefined || info === null) return data
        const enriched = { ...data }
        if (!hasAgent && typeof info.agent === "string" && info.agent.length > 0) {
          enriched.agent = info.agent
        }
        if (!hasParent) {
          const parent = info.parentID ?? info.parentId
          if (typeof parent === "string" && parent.length > 0) enriched.parentID = parent
        }
        if (!hasDirectory) {
          const raw = info.directory ?? info.path
          if (typeof raw === "string" && raw.length > 0) {
            enriched.directory = raw
          } else {
            const fromInfo = resolveLocationDir(info.location, info.subpath ?? data.subpath)
            if (fromInfo !== undefined) {
              enriched.directory = fromInfo
            } else {
              const fromEvent = resolveLocationDir(data.location, data.subpath)
              if (fromEvent !== undefined) {
                enriched.directory = fromEvent
              } else if (data.info !== null && typeof data.info === "object" && !Array.isArray(data.info)) {
                const fromDataInfo = resolveLocationDir(data.info.location, data.info.subpath ?? data.subpath)
                if (fromDataInfo !== undefined) enriched.directory = fromDataInfo
              }
            }
          }
        }
        return enriched
      } catch {
        return data
      }
    }

    const hostCtx = {
      appVersion: ctx.app?.version,
      onShellCreateBefore: async (listener) => {
        await ctx.shell.hook("create.before", (event) => {
          listener({ env: event?.env })
        })
      },
      onPermissionEvaluate: async (listener) => {
        await ctx.permission.hook("evaluate", async (event) => {
          // dispatch-90x revision: the evaluate hook may run in an isolate
          // whose in-memory grants predate an approval persisted by another
          // isolate. Re-sync grants from the file before gated decisions so
          // a live approval is visible wherever the hook runs. Structure
          // only in the log (action + resource count, never values).
          // Probes `permission.evaluate.match` (old exact-equality) and
          // `permission.evaluate.shape` (spent diagnostic) REMOVED from the
          // hot path per revision: match re-implemented old equality and
          // misled post-fix; shape was values-free but spent. The gate
          // itself (dist) is the matcher; this hook only re-syncs + logs
          // `seen`. Async: the host awaits the hook, and the dist gate
          // awaits getSession for session-cwd resolution.
          try {
            const action = event?.action
            if (action === "edit" || action === "write" || action === "patch") {
              syncFromFile(log, "permission.evaluate")
              const resources = event?.resources
              log("permission.evaluate.seen", {
                action,
                resourceCount: Array.isArray(resources) ? resources.length : -1,
              })
              try {
                const segs = (s) => (typeof s === "string" && s.length > 0 ? s.split("/").filter((x) => x.length > 0).length : -1);
                log("probe.evaluate.shape", {
                  action,
                  lens: Array.isArray(resources) ? resources.map((r) => String(r).length) : [],
                  segs: Array.isArray(resources) ? resources.map((r) => segs(String(r))) : [],
                })
              } catch { /* probe never blocks */ }
            }
          } catch {
            /* sync/log must never block the gate */
          }
          await listener(event)
        })
      },
      onToolExecuteBefore: async (listener) => {
        await ctx.tool.hook("execute.before", (event) => {
          listener({ tool: event.tool, input: event.input ?? {}, sessionID: event.sessionID, agent: event.agent })
        })
      },
      registerTools: async (register) => {
        if (typeof ctx.tool?.transform !== "function") {
          log("host.capability.missing", { capability: "tool.transform" })
          return
        }
        log("host.capability.wired", { capability: "registerTools", via: "tool.transform" })
        await ctx.tool.transform((editor) => {
          register({
            add: (def) => {
              log("tools.add", { name: def?.name, namespace: def?.options?.namespace })
              // Wrap execute so the post-mutation state is always persisted.
              // The dist handlers mutate the shared registries without logging,
              // so without this wrapper only the pre-mutation before-hook
              // snapshot would ever reach the file.
              try {
                const original = def?.execute
                if (typeof original === "function") {
                  const toolName = String(def?.name ?? "unknown")
                  def.execute = async (input, context) => {
                    try {
                      if (toolName === "approve") {
                        // the classification boundary for the revoke path
                        try {
                          syncFromFile(log, "tool:approve-presync")
                        } catch {
                          /* presync must never block the tool */
                        }
                      }
                      return await original(input, context)
                    } finally {
                      persistState(`tool:${toolName}`)
                    }
                  }
                }
              } catch {
                /* wrap failure must never block registration */
              }
              editor.add(def)
            },
          })
        })
      },
      onToolExecuteAfter: async (listener) => {
        if (typeof ctx.tool?.hook !== "function") {
          log("host.capability.missing", { capability: "tool.execute.after" })
          return
        }
        log("host.capability.wired", { capability: "onToolExecuteAfter", via: "tool.execute.after" })
        await ctx.tool.hook("execute.after", (event) => {
          try {
            listener({
              tool: event.tool,
              input: event.input ?? {},
              result: event.status === "completed" ? event.result : event.error,
              sessionID: event.sessionID,
              agent: event.agent,
            })
          } finally {
            // Shared snapshot regardless of epoch: every wiring observes the
            // same registries, so any after-hook write is the live state.
            persistState("tool.after-hook")
          }
        })
      },
      onHostEvent: async (types, listener) => {
        if (typeof ctx.event?.subscribe !== "function") {
          log("host.capability.missing", { capability: "event.subscribe" })
          return
        }
        log("host.capability.wired", { capability: "onHostEvent", via: "event.subscribe", types: [...types] })
        const stream = ctx.event.subscribe({ types, signal: myController.signal })
        void (async () => {
          try {
            for await (const event of stream) {
              if (myController.signal.aborted || myEpoch !== anchored.setupEpoch) {
                break
              }
              try {
                let data = event.data ?? {}
                if (event.type === "session.created") {
                  data = await enrichSessionCreatedData(data)
                  try {
                    const evLoc = event.location ?? null;
                    const evDir = evLoc !== null && typeof evLoc === "object" ? evLoc.directory : (typeof evLoc === "string" ? evLoc : "");
                    const dLoc = data.location ?? null;
                    const dDir = dLoc !== null && typeof dLoc === "object" ? (dLoc.directory ?? dLoc.path ?? "") : (typeof dLoc === "string" ? dLoc : "");
                    const segs = (s) => (typeof s === "string" && s.length > 0 ? s.split("/").filter((x) => x.length > 0).length : -1);
                    log("probe.created.locations", { evLen: String(evDir).length, evSegs: segs(String(evDir)), dLen: String(dDir).length, dSegs: segs(String(dDir)), subLen: String(data.subpath ?? "").length });
                  } catch { /* probe never blocks */ }
                }
                await listener({ type: event.type, data })
              } catch (err) {
                log("host.event.listener.error", { message: String(err instanceof Error ? err.message : err) })
              } finally {
                persistState("host.event")
              }
            }
          } catch (err) {
            if (myController.signal.aborted || myEpoch !== anchored.setupEpoch) {
              log("host.event.stream.aborted", { epoch: myEpoch })
            } else {
              log("host.event.stream.error", { message: String(err instanceof Error ? err.message : err) })
            }
          }
        })().catch((err) => {
          try {
            log("host.event.stream.error", { message: String(err instanceof Error ? err.message : err) })
          } catch {
            /* never throw from the plugin */
          }
        })
        log("host.events.subscribed", { types: [...types] })
      },
      onSessionContext: async (listener) => {
        if (typeof ctx.session?.hook !== "function") {
          log("host.capability.missing", { capability: "session.hook(context)" })
          return
        }
        log("host.capability.wired", { capability: "onSessionContext", via: "session.hook(context)" })
        await ctx.session.hook("context", (event) => {
          try {
            // Pass the live event surface through: the plugin appends the
            // three re-injection items to the SAME system array (no copy —
            // edits affect only the outgoing model call, never history).
            listener({
              sessionID: event?.sessionID,
              agent: event?.agent,
              system: event?.system,
            })
          } catch (err) {
            log("session.context.listener.error", { message: String(err instanceof Error ? err.message : err) })
          }
        })
        log("session.context.registered", { hook: "context" })
      },
      getSession: async (query) => {
        if (typeof ctx.session?.get !== "function") {
          log("host.capability.missing", { capability: "session.get" })
          return undefined
        }
        const info = await ctx.session.get({ sessionID: query.sessionID })
        if (info === undefined || info === null) return undefined
        // Host Session.Info carries directory plus parentID, plus location
        // (with directory = the host's edit-relativization base — the session
        // location directory, distinct from location.project.directory —
        // revision round 3); the real session.created event carries neither
        // directory nor agent/parentID, so map them through. directory stays
        // the session cwd; projectDirectory is info.location.directory
        // verbatim (the single evaluate base — never derived, never
        // process.cwd).
        // Fallbacks are value-free key reads: path, then an absolute
        // location, else location+subpath resolved absolute.
        const rawDirectory = info.directory ?? info.path
        let directory =
          typeof rawDirectory === "string" && rawDirectory.length > 0
            ? rawDirectory
            : resolveLocationDir(info.location, info.subpath)
        if (directory === undefined && info.info !== null && typeof info.info === "object" && !Array.isArray(info.info)) {
          directory = resolveLocationDir(info.info.location, info.info.subpath ?? info.subpath)
        }
        const rawLocation = info.location
        const projectDirectory =
          rawLocation !== null && typeof rawLocation === "object" && !Array.isArray(rawLocation) &&
          typeof rawLocation.directory === "string" && rawLocation.directory.length > 0
            ? rawLocation.directory
            : undefined
        return {
          sessionID: info.id ?? info.sessionID ?? query.sessionID,
          parentID: info.parentID,
          agent: info.agent,
          directory,
          ...(projectDirectory !== undefined ? { projectDirectory } : {}),
          outcome: info.outcome,
          time: info.time,
        }
      },
      interruptSession: async (query) => {
        if (typeof ctx.session?.interrupt !== "function") {
          log("host.capability.missing", { capability: "interruptSession" })
          return
        }
        log("host.capability.wired", { capability: "interruptSession", via: "session.interrupt" })
        await ctx.session.interrupt({ sessionID: query.sessionID })
      },
      removeSession: async (query) => {
        if (typeof ctx.session?.remove !== "function") {
          log("host.capability.missing", { capability: "removeSession" })
          return
        }
        log("host.capability.wired", { capability: "removeSession", via: "session.remove" })
        await ctx.session.remove({ sessionID: query.sessionID })
      },
      appendDecisionLog: (line) => {
        try {
          fs.appendFileSync(logFile, line + "\n")
        } catch {
          /* never throw from the plugin */
        }
        persistState("decision-log")
      },
    }
    try {
      await captured.setup(hostCtx)
      priorSetupFailed = false
    } catch (err) {
      priorSetupFailed = true
      throw err
    }
    log("exact.setup.done", { id: captured.id, workspaceRoot })
  },
})
