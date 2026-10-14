// Phase-4 battery: G13 install/update rehearsal + G14 conversion/synthetic-handoff cases.
//
// Authority: docs/v2-migration/PLAN.md sections 8 (Phase 4) + 9 (cutover and
// rollback contract) + docs/v2-migration/EVIDENCE.md G13/G14 rows. Fixture
// synthetic state only — no production reads, no network, no paid calls.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_KILL_SWITCHES,
  SETUP_RETRY_CAP,
  freshFailures,
  runBootstrap,
  type BootstrapEffects,
  type ProjectSignals,
} from "../v2/bootstrap.js";
import { provisionBd } from "../v2/installer.js";
import { healthGate, stageUpdate, type InstallRecord } from "../v2/self-update.js";
import {
  BACKUP_STORES,
  capturePreUpgradeBackup,
  checkQuiescence,
  guardConversion,
  integrateWorkspaceOutput,
  preserveHistory,
  reconcileConfigKey,
  reconcilePilotTask,
  reconcilePluginEntries,
  rollbackHost,
  runMarkerRepair,
  type PilotTaskHandoff,
} from "../v2/conversion.js";

function absentSignals(): ProjectSignals {
  return {
    gitRepoPresent: false,
    nestedInsideRepo: false,
    piSettingsPresent: false,
    piSettingsParseable: false,
    beadsPresent: false,
    beadsEmpty: true,
    bdInstalled: false,
    bdVersion: null,
    doltVersion: null,
    bdUpgradeRefused: false,
    pluginBlock: "absent",
    adviceBlock: "absent",
    settingsEntry: "absent",
    gitignoreEntry: "absent",
    markersCorrupt: false,
  };
}

function okEffects(): BootstrapEffects {
  return {
    gitInit: () => "ok",
    appendGitignore: () => "ok",
    mergeSettings: () => "ok",
    installBd: () => "ok",
    bdInit: () => "ok",
    bdSetupAdvice: () => "ok",
    appendPluginBlock: () => "ok",
    upgradeBd: () => "ok",
    disclose: () => {},
    ask: () => true,
  };
}

function installed(): InstallRecord {
  return {
    tag: "v1.2.0",
    sha: "abc123fullsha",
    installedTag: "v1.2.0",
    installedSha: "abc123fullsha",
    installedAt: "t0",
    selfUpdateEnabled: true,
    keptPrior: { tag: "v1.1.0", sha: "priorsha" },
    updateLog: [],
    consecutiveFailures: 0,
    parked: false,
  };
}

function terminalTask(over: Partial<PilotTaskHandoff> = {}): PilotTaskHandoff {
  return {
    taskId: "pilot-1",
    terminal: true,
    budgetCarried: true,
    revocationsRetained: true,
    approvalsConsumedKept: true,
    cancelledReused: false,
    identityKnown: true,
    ...over,
  };
}

describe("G13 install rehearsal: fixture-shaped fresh setup runs the steps in sequence", () => {
  it("all-absent fixture runs every step with zero failures", () => {
    const report = runBootstrap({
      signals: absentSignals(),
      kill: { ...DEFAULT_KILL_SWITCHES },
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: okEffects(),
    });
    assert.deepEqual(report.steps.map((s) => s.step), ["step1-git", "step2-settings", "step3-beads", "step4-agents"]);
    assert.ok(report.steps.every((s) => s.status === "ran"));
    assert.deepEqual(report.parks, []);
  });

  it("no-clobber: user edits win with divergence disclosed, nothing overwritten", () => {
    const report = runBootstrap({
      signals: { ...absentSignals(), gitRepoPresent: true, pluginBlock: "modified", adviceBlock: "modified", settingsEntry: "modified", gitignoreEntry: "modified" },
      kill: { ...DEFAULT_KILL_SWITCHES },
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: { ...okEffects(), appendPluginBlock: () => "user-edit-wins", bdSetupAdvice: () => "user-edit-wins", mergeSettings: () => "user-edit-wins", appendGitignore: () => "user-edit-wins" },
    });
    assert.ok(report.steps.some((s) => s.status === "skipped-user-edit"));
    assert.ok(report.disclosures.some((d) => /user edit wins/i.test(d)));
  });

  it("retry cap: three failures park visibly under F3-SD-04a and stay parked without re-check", () => {
    const failures = freshFailures();
    const failing: BootstrapEffects = { ...okEffects(), bdInit: () => "failed" };
    let report = runBootstrap({ signals: absentSignals(), kill: { ...DEFAULT_KILL_SWITCHES }, firstPass: true, failures, reattemptParked: false, effects: failing });
    for (let i = 1; i < SETUP_RETRY_CAP; i++) {
      report = runBootstrap({ signals: absentSignals(), kill: { ...DEFAULT_KILL_SWITCHES }, firstPass: true, failures, reattemptParked: false, effects: failing });
    }
    const parked = report.steps.find((s) => s.step === "step3-beads");
    assert.equal(parked?.status, "parked");
    assert.ok(report.parks.some((p) => p.park === "F3-SD-04a" && p.visible && p.readsAsSetup === false));
    const held = runBootstrap({ signals: absentSignals(), kill: { ...DEFAULT_KILL_SWITCHES }, firstPass: true, failures, reattemptParked: false, effects: okEffects() });
    assert.equal(held.steps.find((s) => s.step === "step3-beads")?.status, "parked");
  });

  it("update path: provision stages, activation defers mid-session, health gate reverts once then parks", () => {
    const provisioned = provisionBd({
      installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false,
      os: "darwin", kill: { ...DEFAULT_KILL_SWITCHES }, checksum: { verdict: "verified", reason: "", disclosure: "" },
    });
    assert.equal(provisioned.verdict, "installed");
    const rec = installed();
    const staged = stageUpdate({ record: rec, stagedTag: "v1.3.0", stagedSha: rec.sha, stagedBytesMatchRecordedSha: true, midSession: true, channelReachable: true, trigger: "startup", at: "t1" });
    assert.equal(staged.outcome.verdict, "staged");
    assert.match(staged.outcome.disclosure, /next restart/);
    const once = healthGate(staged.record, { healthy: false, at: "t2" });
    assert.match(once.disclosure, /ONE automatic revert/);
    const twice = healthGate({ ...once.record, consecutiveFailures: 1 }, { healthy: false, at: "t3" });
    assert.equal(twice.parked, true);
  });
});

describe("G14 conversion rehearsal: quiescence + pre-upgrade backup", () => {
  const quiet = { clientsStopped: true, serviceStopped: true, magicWritersStopped: true, beadsWritesStopped: true };

  it("running writers refuse quiescence with the pending list disclosed", () => {
    const out = checkQuiescence({ ...quiet, magicWritersStopped: false });
    assert.equal(out.quiescent, false);
    assert.match(out.disclosure, /Magic writers/);
  });

  it("backup captures the full recovery unit only when quiescent with the project inventory", () => {
    const storesPresent = Object.fromEntries(BACKUP_STORES.map((s) => [s, true]));
    const good = capturePreUpgradeBackup({ quiescent: true, storesPresent, projectInventoryCaptured: true, at: "t0" });
    assert.ok("manifest" in good && good.manifest.captured.length === BACKUP_STORES.length);
    const running = capturePreUpgradeBackup({ quiescent: false, storesPresent, projectInventoryCaptured: true, at: "t0" });
    assert.ok(!("manifest" in running) && running.verdict === "refused");
    const noInventory = capturePreUpgradeBackup({ quiescent: true, storesPresent, projectInventoryCaptured: false, at: "t0" });
    assert.ok(!("manifest" in noInventory) && noInventory.verdict === "refused");
    const gap = capturePreUpgradeBackup({ quiescent: true, storesPresent: { ...storesPresent, "beads-dolt-whole": false }, projectInventoryCaptured: true, at: "t0" });
    assert.ok(!("manifest" in gap) && gap.verdict === "refused" && /beads-dolt-whole/.test(gap.disclosure));
  });
});

describe("G14 conversion rehearsal: config migration + Magic handling", () => {
  it("V1-only keys reconcile with disclosure; ordinary keys carry verbatim", () => {
    for (const key of ["instructions", "subagent_depth", "agent", "agents"]) {
      const out = reconcileConfigKey(key);
      assert.equal(out.disposition, "reconciled");
      assert.ok(out.disclosure.length > 0);
    }
    const carried = reconcileConfigKey("permissions.deny");
    assert.equal(carried.disposition, "carried");
    assert.equal(carried.disclosure, "");
  });

  it("duplicate JSON/JSONC + singular/plural plugin entries reconcile to one winner or park", () => {
    const winner = reconcilePluginEntries(["tgo-seat", "TGO-SEAT"]);
    assert.ok("winner" in winner);
    const conflict = reconcilePluginEntries(["tgo-seat", "dispatch-seat"]);
    assert.ok(!("winner" in conflict) && conflict.verdict === "parked");
    const empty = reconcilePluginEntries([]);
    assert.ok(!("winner" in empty) && empty.verdict === "refused");
  });

  it("marker repair runs pre-conversion only; the present marker refuses reconversion", () => {
    const repaired = runMarkerRepair({ markerRepaired: false, markerPresent: false, postUpgradeMessages: 0 });
    assert.ok("state" in repaired && repaired.state.markerRepaired);
    const late = runMarkerRepair({ markerRepaired: true, markerPresent: true, postUpgradeMessages: 3 });
    assert.ok(!("state" in late) && late.verdict === "refused");
    const unrepaired = guardConversion({ markerRepaired: false, markerPresent: false, postUpgradeMessages: 0 });
    assert.equal(unrepaired.verdict, "refused");
    const retry = guardConversion({ markerRepaired: true, markerPresent: true, postUpgradeMessages: 3 });
    assert.equal(retry.verdict, "refused");
    assert.match(retry.disclosure, /never clear the marker/);
    assert.equal(guardConversion({ markerRepaired: true, markerPresent: false, postUpgradeMessages: 0 }).verdict, "admitted");
  });

  it("history preserves as source-linked evidence without overwriting production", () => {
    const base = { exportPreservesIds: true, mechanism: "export-import-verified" as const, overwritesProduction: false, lineageMapped: true };
    assert.equal(preserveHistory(base).verdict, "admitted");
    assert.equal(preserveHistory({ ...base, overwritesProduction: true }).verdict, "refused");
    assert.equal(preserveHistory({ ...base, lineageMapped: false }).verdict, "parked");
    const brokenExport = preserveHistory({ ...base, exportPreservesIds: false });
    assert.equal(brokenExport.verdict, "parked");
    assert.match(brokenExport.disclosure, /provenance map/);
    assert.equal(preserveHistory({ ...base, mechanism: "provenance-map", exportPreservesIds: false }).verdict, "admitted");
  });
});

describe("G14 synthetic-handoff battery: terminal tasks, outputs, rollback", () => {
  it("terminal identity-mapped tasks admit; unconfirmed stops and unknown identities park", () => {
    assert.equal(reconcilePilotTask(terminalTask()).verdict, "admitted");
    const open = reconcilePilotTask(terminalTask({ terminal: false }));
    assert.equal(open.verdict, "parked");
    const unknown = reconcilePilotTask(terminalTask({ identityKnown: false }));
    assert.equal(unknown.verdict, "parked");
  });

  it("budget reset, revived grants, approval replay and cancelled reuse refuse", () => {
    assert.match(reconcilePilotTask(terminalTask({ budgetCarried: false })).reason, /budget reset/);
    assert.match(reconcilePilotTask(terminalTask({ revocationsRetained: false })).reason, /revived grant/);
    assert.match(reconcilePilotTask(terminalTask({ approvalsConsumedKept: false })).reason, /approval replay/);
    assert.match(reconcilePilotTask(terminalTask({ cancelledReused: true })).reason, /cancelled-task reuse/);
    for (const t of [
      terminalTask({ budgetCarried: false }),
      terminalTask({ revocationsRetained: false }),
      terminalTask({ approvalsConsumedKept: false }),
      terminalTask({ cancelledReused: true }),
    ]) {
      assert.equal(reconcilePilotTask(t).verdict, "refused");
    }
  });

  it("workspace outputs integrate under F1 authority: overlap/scope park, budget reset refuses", () => {
    const base = { outputId: "out-1", baseRevision: "abc", targetRevision: "abc", overlap: false, scopeChanged: false, expertVerdict: true, userApproved: true, budgetReset: false };
    assert.equal(integrateWorkspaceOutput(base).verdict, "admitted");
    assert.equal(integrateWorkspaceOutput({ ...base, overlap: true }).verdict, "parked");
    assert.equal(integrateWorkspaceOutput({ ...base, scopeChanged: true }).verdict, "parked");
    assert.equal(integrateWorkspaceOutput({ ...base, expertVerdict: false }).verdict, "parked");
    assert.equal(integrateWorkspaceOutput({ ...base, userApproved: false }).verdict, "parked");
    assert.equal(integrateWorkspaceOutput({ ...base, budgetReset: true }).verdict, "refused");
  });

  it("host rollback restores only after post-cutover capture; uncertain reconciliation parks", () => {
    const good = { writersStopped: true, postCutoverPreserved: true, ledgerReconciled: true, uncertain: false };
    assert.equal(rollbackHost(good).verdict, "admitted");
    assert.equal(rollbackHost({ ...good, writersStopped: false }).verdict, "refused");
    assert.equal(rollbackHost({ ...good, postCutoverPreserved: false }).verdict, "refused");
    assert.equal(rollbackHost({ ...good, uncertain: true }).verdict, "parked");
    assert.equal(rollbackHost({ ...good, ledgerReconciled: false }).verdict, "parked");
  });
});
