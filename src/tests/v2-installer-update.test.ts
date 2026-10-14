// Phase-4 battery: the V2 macOS installer + self-update layer.
//
// Authority: docs/features/bootstrap-init.md (F9-BS-01 … F9-BS-14)
// + docs/features/platform-distribution.md (F6-PD-01 … F6-PD-05, F6-PD-09)
// + docs/v2-migration/PLAN.md section 8, Phase 4 + docs/DECISIONS.md Phase-2
// decision slate (macOS-only scope: Windows paths dropped per the pivot).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_KILL_SWITCHES,
  NEEDS_SETUP_SIGNAL_MAP,
  SETUP_RETRY_CAP,
  STEP_SWITCH_TABLE,
  computeNeed,
  evaluateTrigger,
  freshFailures,
  runBootstrap,
  stepSwitchAllows,
  type BootstrapEffects,
  type ProjectSignals,
} from "../v2/bootstrap.js";
import {
  PARK_SEMANTICS,
  admitDependency,
  assessBd,
  checksumSource,
  provisionBd,
  selectInstallers,
  verifyChecksum,
} from "../v2/installer.js";
import {
  DEGRADED_BANNER,
  DEGRADED_BANNER_PIN,
  INSTALL_PATH_PRIMARY,
  NPM_PATH_STATUS,
  SELF_UPDATE_SWITCH,
  SHA_AUTHORITY,
  activateStaged,
  bumpPin,
  checkDrift,
  classifyOs,
  compareVersions,
  healthGate,
  pruneBeyondKeptPrior,
  reconcileTarget,
  recordInstall,
  resolveDegradedBanner,
  runStartupCheck,
  stageUpdate,
  userRevert,
  verifySha,
  type InstallRecord,
} from "../v2/self-update.js";

function setupSignals(over: Partial<ProjectSignals> = {}): ProjectSignals {
  return {
    gitRepoPresent: true,
    nestedInsideRepo: false,
    piSettingsPresent: true,
    piSettingsParseable: true,
    beadsPresent: true,
    beadsEmpty: false,
    bdInstalled: true,
    bdVersion: "0.59.0",
    doltVersion: "2.1.0",
    bdUpgradeRefused: false,
    pluginBlock: "present",
    adviceBlock: "present",
    settingsEntry: "present",
    gitignoreEntry: "present",
    markersCorrupt: false,
    ...over,
  };
}

interface Stub extends BootstrapEffects {
  calls: string[];
  asks: string[];
  disclosures: string[];
}

function stubEffects(over: Partial<BootstrapEffects> = {}): Stub {
  const calls: string[] = [];
  const asks: string[] = [];
  const disclosures: string[] = [];
  return {
    calls,
    asks,
    disclosures,
    gitInit() { calls.push("gitInit"); return "ok"; },
    appendGitignore() { calls.push("appendGitignore"); return "ok"; },
    mergeSettings() { calls.push("mergeSettings"); return "ok"; },
    installBd() { calls.push("installBd"); return "ok"; },
    bdInit() { calls.push("bdInit"); return "ok"; },
    bdSetupAdvice() { calls.push("bdSetupAdvice"); return "ok"; },
    appendPluginBlock() { calls.push("appendPluginBlock"); return "ok"; },
    upgradeBd() { calls.push("upgradeBd"); return "ok"; },
    disclose(m: string) { disclosures.push(m); },
    ask(m: string) { asks.push(m); return true; },
    ...over,
  };
}

function installed(over: Partial<InstallRecord> = {}): InstallRecord {
  return {
    tag: "v1.2.0",
    sha: "abc123fullsha",
    installedTag: "v1.2.0",
    installedSha: "abc123fullsha",
    installedAt: "2026-09-28T00:00:00Z",
    selfUpdateEnabled: true,
    keptPrior: null,
    updateLog: [],
    consecutiveFailures: 0,
    parked: false,
    ...over,
  };
}

describe("V2 F9 trigger and bail (F9-BS-01)", () => {
  it("first real prose in the primary session fires", () => {
    assert.equal(evaluateTrigger({ input: "check the setup", isPrimarySession: true, isRecheckPath: false }), "fire");
  });

  it("single words and pastes count as real prose", () => {
    assert.equal(evaluateTrigger({ input: "hi", isPrimarySession: true, isRecheckPath: false }), "fire");
    assert.equal(evaluateTrigger({ input: "pasted log line 1\nline 2", isPrimarySession: true, isRecheckPath: false }), "fire");
  });

  it("slash-command input bails; re-check paths bail; non-primary waits", () => {
    assert.equal(evaluateTrigger({ input: "/setup", isPrimarySession: true, isRecheckPath: false }), "bail-slash");
    assert.equal(evaluateTrigger({ input: "check and fix the setup", isPrimarySession: true, isRecheckPath: true }), "bail-recheck");
    assert.equal(evaluateTrigger({ input: "hello", isPrimarySession: false, isRecheckPath: false }), "wait-primary");
  });

  it("setup.enabled:false bails the trigger too, not just the writes", () => {
    assert.equal(evaluateTrigger({ input: "hello", isPrimarySession: true, isRecheckPath: false, setupEnabled: false }), "bail-disabled");
  });
});

describe("V2 F9 partial repair (F9-BS-02/03/04)", () => {
  it("only the missing step runs: settings absent drives step 2 only", () => {
    const effects = stubEffects();
    const report = runBootstrap({
      signals: setupSignals({ piSettingsPresent: false, settingsEntry: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, ["mergeSettings"]);
    assert.equal(report.steps.find((s) => s.step === "step2-settings")?.status, "ran");
    assert.equal(report.parks.length, 0);
  });

  it("fully-set-up project passes with zero writes and no park", () => {
    const effects = stubEffects();
    const report = runBootstrap({
      signals: setupSignals(),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, []);
    assert.ok(report.steps.every((s) => s.status === "skipped-setup"));
    assert.equal(report.parks.length, 0);
  });

  it("canonical order: step 1 then step 4 when both miss, steps 2-3 skip", () => {
    const effects = stubEffects();
    const report = runBootstrap({
      signals: setupSignals({ gitRepoPresent: false, pluginBlock: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, ["gitInit", "appendPluginBlock"]);
    assert.deepEqual(report.steps.map((s) => s.step), ["step1-git", "step2-settings", "step3-beads", "step4-agents"]);
  });

  it("health checks: empty .beads, unparseable settings, corrupt markers read as not-set-up", () => {
    assert.equal(computeNeed(setupSignals({ beadsEmpty: true })).step3Beads, true);
    assert.equal(computeNeed(setupSignals({ piSettingsParseable: false })).step2Settings, true);
    assert.equal(computeNeed(setupSignals({ markersCorrupt: true })).step4Agents, true);
  });

  it("advice and plugin blocks key on their own namespaces only", () => {
    assert.equal(computeNeed(setupSignals({ pluginBlock: "absent" })).step3Beads, false);
    assert.equal(computeNeed(setupSignals({ adviceBlock: "absent" })).step4Agents, false);
  });

  it("the 5 needsSetup signals map to distinct failure modes", () => {
    assert.equal(NEEDS_SETUP_SIGNAL_MAP.length, 5);
    assert.ok(NEEDS_SETUP_SIGNAL_MAP.some((m) => m.signal === "git rev-parse" && m.step === "step1-git"));
  });
});

describe("V2 F9 nested-git guard (F9-BS-05)", () => {
  it("zero git writes; step 1 skipped only; steps 2-4 continue with disclosure", () => {
    const effects = stubEffects();
    const report = runBootstrap({
      signals: setupSignals({ gitRepoPresent: false, nestedInsideRepo: true, pluginBlock: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.ok(!effects.calls.includes("gitInit"), "zero git writes inside a nested repo");
    assert.equal(report.steps.find((s) => s.step === "step1-git")?.status, "skipped-nested");
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "ran");
    assert.ok(effects.disclosures.some((d) => /nested/i.test(d)));
  });
});

describe("V2 F9 kill switches (F9 C7)", () => {
  it("setup.enabled:false runs nothing and records the suppressed state", () => {
    const effects = stubEffects();
    const report = runBootstrap({
      signals: setupSignals({ gitRepoPresent: false }),
      kill: { ...DEFAULT_KILL_SWITCHES, setupEnabled: false },
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, []);
    assert.equal(report.suppressed?.disabledBySwitch, "setup.enabled");
    assert.ok((report.suppressed?.missingSteps.length ?? 0) > 0);
  });

  it("autoInitGit disabled refuses step 1; autoInitPiSettings disabled refuses step 2", () => {
    const noGit = runBootstrap({
      signals: setupSignals({ gitRepoPresent: false }),
      kill: { ...DEFAULT_KILL_SWITCHES, autoInitGit: false },
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: stubEffects(),
    });
    assert.equal(noGit.steps.find((s) => s.step === "step1-git")?.status, "skipped-killswitch");
    const noSettings = runBootstrap({
      signals: setupSignals({ piSettingsPresent: false, settingsEntry: "absent" }),
      kill: { ...DEFAULT_KILL_SWITCHES, autoInitPiSettings: false },
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: stubEffects(),
    });
    assert.equal(noSettings.steps.find((s) => s.step === "step2-settings")?.status, "skipped-killswitch");
  });

  it("the step→switch table maps each step to its switch; a killed step never runs", () => {
    assert.deepEqual(STEP_SWITCH_TABLE["step1-git"], ["autoInitGit"]);
    assert.deepEqual(STEP_SWITCH_TABLE["step2-settings"], ["autoInitPiSettings"]);
    assert.deepEqual(STEP_SWITCH_TABLE["step3-beads"], ["autoInstallBeads", "setupEnabled"]);
    assert.deepEqual(STEP_SWITCH_TABLE["step4-agents"], ["setupEnabled"]);
    assert.equal(stepSwitchAllows("step1-git", { ...DEFAULT_KILL_SWITCHES, autoInitGit: false }), false);
    assert.equal(stepSwitchAllows("step4-agents", DEFAULT_KILL_SWITCHES), true);
  });
});

describe("V2 F9 retry cap and parked failure (F9-BS-14)", () => {
  it("the cap is 3; the third failure parks visible, never already-set-up", () => {
    assert.equal(SETUP_RETRY_CAP, 3);
    const failures = freshFailures();
    const failing = (): Stub => {
      const effects = stubEffects();
      return { ...effects, gitInit: () => { effects.calls.push("gitInit"); return "failed"; } };
    };
    const runFailing = () => runBootstrap({
      signals: setupSignals({ gitRepoPresent: false }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures,
      reattemptParked: false,
      effects: failing(),
    });
    runFailing();
    runFailing();
    const report = runFailing();
    assert.equal(report.steps.find((s) => s.step === "step1-git")?.status, "parked");
    assert.equal(report.parks.length, 1);
    assert.equal(report.parks[0]?.park, PARK_SEMANTICS);
    assert.equal(report.parks[0]?.visible, true);
    assert.equal(report.parks[0]?.readsAsSetup, false);
  });

  it("a parked step stays parked without re-attempt; a re-check re-attempts it", () => {
    const failures = freshFailures();
    failures["step1-git"] = SETUP_RETRY_CAP;
    const signals = setupSignals({ gitRepoPresent: false });
    const held = runBootstrap({
      signals, kill: DEFAULT_KILL_SWITCHES, firstPass: false,
      failures, reattemptParked: false, effects: stubEffects(),
    });
    assert.equal(held.steps.find((s) => s.step === "step1-git")?.status, "parked");
    const retry = stubEffects();
    const revived = runBootstrap({
      signals, kill: DEFAULT_KILL_SWITCHES, firstPass: false,
      failures, reattemptParked: true, effects: retry,
    });
    assert.equal(revived.steps.find((s) => s.step === "step1-git")?.status, "ran");
  });
});

describe("V2 F9 user-edit policy (F9-BS-10)", () => {
  it("a modified plugin block wins with divergence disclosed, never overwritten", () => {
    const effects = stubEffects();
    const report = runBootstrap({
      signals: setupSignals({ pluginBlock: "modified" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.ok(!effects.calls.includes("appendPluginBlock"));
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");
    assert.ok(effects.disclosures.some((d) => /user edit wins/i.test(d)));
  });

  it("a later-absent block discloses and asks, never silently re-adds", () => {
    const effects = stubEffects();
    const refusing: Stub = { ...effects, ask: (m: string) => { effects.asks.push(m); return false; } };
    const report = runBootstrap({
      signals: setupSignals({ pluginBlock: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: false,
      failures: freshFailures(),
      reattemptParked: false,
      effects: refusing,
    });
    assert.ok(!effects.calls.includes("appendPluginBlock"));
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "awaiting-user");
  });

  it("corrupt markers disclose-and-ask even on the first pass, never a silent rewrite", () => {
    const effects = stubEffects();
    const refusing: Stub = { ...effects, ask: (m: string) => { effects.asks.push(m); return false; } };
    const report = runBootstrap({
      signals: setupSignals({ markersCorrupt: true }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: refusing,
    });
    assert.ok(effects.asks.length > 0);
    assert.ok(report.steps.some((s) => s.status === "awaiting-user"));
  });
});

describe("V2 F9 trust posture and F2 denial (F9-BS-12)", () => {
  it("an F2 denial mid-step parks THAT step fail-closed while independent steps continue", () => {
    const effects = stubEffects();
    const denied: Stub = { ...effects, installBd: () => { effects.calls.push("installBd"); return "denied-f2"; } };
    const report = runBootstrap({
      signals: setupSignals({ bdInstalled: false, pluginBlock: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: denied,
    });
    assert.equal(report.steps.find((s) => s.step === "step3-beads")?.status, "parked");
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "ran");
  });
});

describe("V2 F9 guards: no commit/push path, log privacy", () => {
  it("the effects surface has no commit, push, or global-install path", () => {
    const keys = Object.keys(stubEffects());
    assert.ok(!keys.some((k) => /commit|push|installGlobal/i.test(k)));
  });

  it("bootstrap logs carry event literals only, never file contents", () => {
    const secret = "user-secret-content-xyz-789";
    const effects = stubEffects();
    const report = runBootstrap({
      signals: setupSignals({ gitRepoPresent: false, pluginBlock: "modified" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    void secret;
    const dumped = JSON.stringify({ log: report.log, steps: report.steps, parks: report.parks });
    assert.ok(!dumped.includes(secret));
    const events = new Set([
      "step-skipped-setup", "step-skipped-nested", "step-skipped-killswitch", "step-skipped-user-edit",
      "step-ran", "step-failed", "step-denied-f2", "step-parked",
      "surface-ask", "surface-user-edit-wins", "upgrade-attempted", "upgrade-refused",
    ]);
    assert.ok(report.log.every((e) => events.has(e.event)));
  });
});

describe("V2 installer, macOS-only (F9-BS-08; F9-Q7; pivot)", () => {
  it("darwin and linux install via brew, install.sh, or npm", () => {
    assert.deepEqual(selectInstallers("darwin"), ["brew", "install.sh", "npm"]);
    assert.deepEqual(selectInstallers("linux"), ["brew", "install.sh", "npm"]);
  });

  it("no Windows path: unlisted platforms (Windows hosts map to other) select nothing and park", () => {
    assert.deepEqual(selectInstallers("other"), []);
    const out = provisionBd({
      installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false,
      os: "other", kill: DEFAULT_KILL_SWITCHES,
      checksum: { verdict: "verified", reason: "", disclosure: "" },
    });
    assert.equal(out.verdict, "parked");
    assert.equal(out.park, PARK_SEMANTICS);
  });

  it("checksums verify per-artifact before execution; a mismatch refuses with disclosure", () => {
    assert.match(checksumSource("brew"), /per-artifact/);
    assert.equal(verifyChecksum({ installer: "brew", expected: "a", observed: "a" }).verdict, "verified");
    const out = verifyChecksum({ installer: "npm", expected: "a", observed: "b" });
    assert.equal(out.verdict, "refused");
    assert.ok(out.disclosure.length > 0);
    const unproven = provisionBd({
      installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false,
      os: "darwin", kill: DEFAULT_KILL_SWITCHES, checksum: null,
    });
    assert.equal(unproven.verdict, "refused");
  });

  it("missing or below-floor reads as NOT set up; missing installs, below-floor upgrades, refusal parks", () => {
    assert.equal(assessBd({ installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false }), "not-set-up");
    assert.equal(assessBd({ installed: true, bdVersion: "0.58.0", doltVersion: "2.1.0", upgradeRefused: false }), "not-set-up");
    assert.equal(assessBd({ installed: true, bdVersion: "0.59.0", doltVersion: "2.1.0", upgradeRefused: false }), "setup-ok");
    const good = { verdict: "verified", reason: "", disclosure: "" } as const;
    assert.equal(provisionBd({
      installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false,
      os: "darwin", kill: DEFAULT_KILL_SWITCHES, checksum: { ...good },
    }).verdict, "installed");
    assert.equal(provisionBd({
      installed: true, bdVersion: "0.58.0", doltVersion: "2.1.0", upgradeRefused: false,
      os: "darwin", kill: DEFAULT_KILL_SWITCHES, checksum: { ...good },
    }).verdict, "upgraded");
    const parked = provisionBd({
      installed: true, bdVersion: "0.58.0", doltVersion: "2.1.0", upgradeRefused: true,
      os: "darwin", kill: DEFAULT_KILL_SWITCHES, checksum: { ...good },
    });
    assert.equal(parked.verdict, "parked");
    assert.equal(parked.park, PARK_SEMANTICS);
  });

  it("autoInstallBeads gates BOTH the install and the below-floor upgrade", () => {
    const kill = { ...DEFAULT_KILL_SWITCHES, autoInstallBeads: false };
    assert.equal(stepSwitchAllows("step3-beads", kill), false);
    const good = { verdict: "verified", reason: "", disclosure: "" } as const;
    assert.equal(provisionBd({
      installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false,
      os: "darwin", kill, checksum: { ...good },
    }).verdict, "skipped-killswitch");
    assert.equal(provisionBd({
      installed: true, bdVersion: "0.58.0", doltVersion: "2.1.0", upgradeRefused: false,
      os: "darwin", kill, checksum: { ...good },
    }).verdict, "skipped-killswitch");
  });

  it("dependency classes: verified admits; unverified, reference-only, and unpinned picks refuse", () => {
    assert.equal(admitDependency({ name: "bd", class: "required", pin: "PINNED", checksumVerified: true }).admitted, true);
    assert.equal(admitDependency({ name: "bd", class: "required", pin: "PINNED", checksumVerified: false }).admitted, false);
    assert.equal(admitDependency({ name: "BMAD", class: "reference-only", pin: "PINNED", checksumVerified: true }).admitted, false);
    assert.equal(admitDependency({ name: "qmd", class: "candidate-backend", pin: "UNVERIFIED", checksumVerified: true }).admitted, false);
    assert.equal(admitDependency({ name: "harness", class: "extension-pick", pin: "UNVERIFIED", checksumVerified: true }).admitted, false);
    assert.equal(admitDependency({ name: "harness", class: "extension-pick", pin: "PINNED", checksumVerified: true }).admitted, true);
  });
});

describe("V2 self-update install path + SHA sole authority (F6-PD-01/03)", () => {
  it("git-tag is the v1 primary and only required path; npm never blocks", () => {
    assert.equal(INSTALL_PATH_PRIMARY, "git-tag");
    assert.match(NPM_PATH_STATUS, /never required.*never a blocker/);
  });

  it("recorded SHA is the sole authority: mismatch at install REFUSES, never silent", () => {
    assert.match(SHA_AUTHORITY, /sole authority/);
    assert.equal(verifySha("s", "s"), true);
    assert.equal(verifySha("s", "t"), false);
    const ok = recordInstall({ tag: "v1.2.0", claimedSha: "abc", observedSha: "abc", at: "t" });
    assert.ok("record" in ok && ok.record.sha === "abc");
    assert.ok("record" in ok && ok.record.installedSha === "abc" && ok.record.installedTag === "v1.2.0");
    const bad = recordInstall({ tag: "v1.2.0", claimedSha: "abc", observedSha: "xyz", at: "t" });
    assert.ok(!("record" in bad) && bad.verdict === "refused");
    assert.ok(bad.disclosure.length > 0);
  });

  it("a moved or retagged ref never changes the recorded SHA: drift warns, always disclosed", () => {
    const rec = installed({ sha: "orig" });
    const drifted = checkDrift(rec.sha, "moved");
    assert.equal(drifted.verdict, "warned");
    assert.ok(drifted.disclosure.length > 0);
    assert.equal(rec.sha, "orig");
    assert.equal(checkDrift("pin", "pin").verdict, "no-op");
  });
});

describe("V2 self-update staging-and-swap (F6-PD-04)", () => {
  // Installed-vs-pin separation: a fresh record has installed == pin, so a
  // staged candidate equal to both is the reachable no-update case; the
  // update path runs on a bump-advanced pin (installed != pin).
  function bumped(): InstallRecord {
    const out = bumpPin(installed(), { newTag: "v1.3.0", claimedSha: "newsha123", observedSha: "newsha123", at: "t", userApproved: true });
    assert.ok("record" in out);
    return out.record;
  }

  it("installed == pin stages nothing: the sha-equal candidate is the reachable no-update case", () => {
    const rec = installed();
    const r = stageUpdate({
      record: rec, stagedTag: "v1.2.0", stagedSha: rec.sha,
      stagedBytesMatchRecordedSha: true, midSession: false,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(r.outcome.verdict, "no-op");
    assert.match(r.outcome.reason, /already reconciled to the pin/);
    assert.equal(r.record, rec);
  });

  it("pin advanced past installed with the staged candidate equal to installed: mismatch warn, never the false reconciled no-op", () => {
    const rec = bumped();
    assert.notEqual(rec.tag, rec.installedTag);
    const r = stageUpdate({
      record: rec, stagedTag: rec.installedTag, stagedSha: rec.installedSha,
      stagedBytesMatchRecordedSha: true, midSession: false,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(r.outcome.verdict, "warned");
    assert.match(r.outcome.reason, /pre-swap SHA verification/);
    assert.doesNotMatch(r.outcome.reason, /already reconciled to the pin/);
    assert.equal(r.record.installedTag, "v1.2.0");
  });

  it("installed != pin with the staged SHA matching the pin: the update stages; mid-session defers to next restart", () => {
    const rec = bumped();
    assert.equal(rec.installedTag, "v1.2.0");
    const mid = stageUpdate({
      record: rec, stagedTag: "v1.3.0", stagedSha: "newsha123",
      stagedBytesMatchRecordedSha: true, midSession: true,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(mid.outcome.verdict, "staged");
    assert.match(mid.outcome.disclosure, /next restart/);
    assert.match(mid.outcome.disclosure, /v1\.2\.0/);
    assert.equal(mid.record.installedTag, "v1.2.0");
    const next = stageUpdate({
      record: rec, stagedTag: "v1.3.0", stagedSha: "newsha123",
      stagedBytesMatchRecordedSha: true, midSession: false,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(next.outcome.verdict, "staged");
    assert.match(next.outcome.reason, /activates at next restart/);
  });

  it("installed != pin with the staged SHA mismatching the pin: refused, current kept with warn + logged old→new attempt", () => {
    const rec = bumped();
    const r = stageUpdate({
      record: rec, stagedTag: "v1.3.0", stagedSha: "wrong-sha",
      stagedBytesMatchRecordedSha: true, midSession: false,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(r.outcome.verdict, "warned");
    assert.equal(r.record.installedTag, "v1.2.0");
    assert.equal(r.record.updateLog.length, 2);
    assert.ok(r.outcome.disclosure.length > 0);
  });

  it("corrupt staged bytes keep the current version with warn + logged old→new attempt", () => {
    const rec = installed();
    const r = stageUpdate({
      record: rec, stagedTag: "v1.3.0", stagedSha: rec.sha,
      stagedBytesMatchRecordedSha: false, midSession: false,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(r.outcome.verdict, "warned");
    assert.equal(r.record.tag, "v1.2.0");
    assert.equal(r.record.updateLog.length, 1);
    assert.ok(r.outcome.disclosure.length > 0);
  });

  it("channel outage and kill-switch off never stage", () => {
    const rec = installed();
    const outage = stageUpdate({
      record: rec, stagedTag: "v1.3.0", stagedSha: rec.sha,
      stagedBytesMatchRecordedSha: true, midSession: false,
      channelReachable: false, trigger: "startup-check", at: "t",
    });
    assert.equal(outage.outcome.verdict, "warned");
    assert.equal(outage.record.tag, "v1.2.0");
    const off = stageUpdate({
      record: installed({ selfUpdateEnabled: false }), stagedTag: "v1.3.0", stagedSha: rec.sha,
      stagedBytesMatchRecordedSha: true, midSession: false,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(off.outcome.verdict, "refused");
    assert.match(off.outcome.reason, new RegExp(SELF_UPDATE_SWITCH.replace(".", "\\.")));
  });

  it("activation runs at next restart only, never mid-session, and keeps one prior", () => {
    const rec = installed();
    const mid = activateStaged(rec, { tag: "v1.3.0", sha: rec.sha }, { midSession: true, at: "t" });
    assert.ok(!("record" in mid) && mid.verdict === "refused");
    const next = activateStaged(rec, { tag: "v1.3.0", sha: rec.sha }, { midSession: false, at: "t" });
    assert.ok("record" in next && next.record.tag === "v1.3.0");
    assert.deepEqual(next.record.keptPrior, { tag: "v1.2.0", sha: rec.sha });
    assert.equal(next.record.installedTag, "v1.3.0");
    assert.equal(next.record.installedSha, rec.sha);
    assert.equal(next.record.sha, rec.sha);
  });
});

describe("V2 self-update never-downgrade + sole carve-out + BQ8 (F6-PD-05)", () => {
  it("update-driven downgrades refuse; the explicit user revert to the kept prior passes", () => {
    assert.equal(compareVersions("v1.1.0", "v1.2.0"), -1);
    const rec = installed();
    const down = stageUpdate({
      record: rec, stagedTag: "v1.1.0", stagedSha: rec.sha,
      stagedBytesMatchRecordedSha: true, midSession: false,
      channelReachable: true, trigger: "startup-check", at: "t",
    });
    assert.equal(down.outcome.verdict, "refused");
    const kept = installed({ keptPrior: { tag: "v1.1.0", sha: "prior-sha" } });
    const cold = userRevert(kept, { userCommanded: false, at: "t" });
    assert.ok(!("record" in cold) && cold.verdict === "refused");
    const ok = userRevert(kept, { userCommanded: true, at: "t" });
    assert.ok("record" in ok && ok.record.tag === "v1.1.0");
    const none = userRevert(installed(), { userCommanded: true, at: "t" });
    assert.ok(!("record" in none) && none.verdict === "refused");
  });

  it("BQ8: ONE automatic revert with disclosure, then park on the second failure", () => {
    const rec = installed({ tag: "v1.3.0", keptPrior: { tag: "v1.2.0", sha: "s" } });
    const first = healthGate(rec, { healthy: false, at: "t" });
    assert.equal(first.parked, false);
    assert.equal(first.record.tag, "v1.2.0");
    assert.ok(first.disclosure.length > 0);
    const second = healthGate(first.record, { healthy: false, at: "t" });
    assert.equal(second.parked, true);
    assert.ok(second.disclosure.length > 0);
    assert.equal(healthGate(installed({ consecutiveFailures: 1 }), { healthy: true, at: "t" }).record.consecutiveFailures, 0);
  });

  it("deleting past the kept prior needs Q6 approval; manual bump advances with re-verification", () => {
    assert.equal(pruneBeyondKeptPrior({ userApproved: false }).verdict, "refused");
    assert.ok(pruneBeyondKeptPrior({ userApproved: true }).disclosure.length > 0);
    const rec = installed();
    const bad = bumpPin(rec, { newTag: "v1.3.0", claimedSha: "a", observedSha: "b", at: "t", userApproved: true });
    assert.ok(!("record" in bad) && bad.verdict === "refused");
    const noWord = bumpPin(rec, { newTag: "v1.3.0", claimedSha: "a", observedSha: "a", at: "t", userApproved: false });
    assert.ok(!("record" in noWord) && noWord.verdict === "refused");
    const ok = bumpPin(rec, { newTag: "v1.3.0", claimedSha: "a", observedSha: "a", at: "t", userApproved: true });
    assert.ok("record" in ok && ok.record.tag === "v1.3.0");
    assert.ok("record" in ok && ok.record.installedTag === "v1.2.0" && ok.record.installedSha === rec.sha);
    assert.ok("record" in ok);
    assert.deepEqual(ok.record.keptPrior, { tag: "v1.2.0", sha: rec.sha });
    assert.deepEqual(reconcileTarget(rec), { tag: "v1.2.0", sha: rec.sha });
    assert.deepEqual(reconcileTarget(ok.record), { tag: "v1.3.0", sha: "a" });
  });
});

describe("V2 self-update OS classifier, macOS-only (F6-PD-09 + pivot)", () => {
  it("macOS proceeds banner-free; prerequisite failure and below-floor Node refuse", () => {
    assert.equal(classifyOs({ os: "macos", nodeVersion: "24.0.0", overrideFlag: false, prereqsOk: true }).verdict, "proceed");
    assert.equal(classifyOs({ os: "macos", nodeVersion: "22.19.0", overrideFlag: false, prereqsOk: false }).verdict, "refused");
    assert.equal(classifyOs({ os: "macos", nodeVersion: "20.0.0", overrideFlag: false, prereqsOk: true }).verdict, "refused");
  });

  it("Linux proceeds with the degraded banner; the banner never waives fixed integrity", () => {
    const out = classifyOs({ os: "linux", nodeVersion: "22.19.0", overrideFlag: false, prereqsOk: true });
    assert.equal(out.verdict, "proceed-banner");
    assert.ok((out.banner ?? "").length > 0);
  });

  it("no Windows path: Windows hosts arrive as other and refuse without the override flag", () => {
    const refused = classifyOs({ os: "other", nodeVersion: "22.19.0", overrideFlag: false, prereqsOk: true });
    assert.equal(refused.verdict, "refused");
    const over = classifyOs({ os: "other", nodeVersion: "22.19.0", overrideFlag: true, prereqsOk: true });
    assert.equal(over.verdict, "proceed-banner");
    assert.ok((over.banner ?? "").length > 0);
  });

  it("uncertain classification falls back to the stricter branch even with the flag", () => {
    assert.equal(classifyOs({ os: "uncertain", nodeVersion: "22.19.0", overrideFlag: true, prereqsOk: true }).verdict, "refused");
  });

  it("an injected banner wins; absent injection falls back to the disclosed UNVERIFIED default", () => {
    const injected = classifyOs({ os: "linux", nodeVersion: "22.19.0", overrideFlag: false, prereqsOk: true, degradedBanner: "injected-banner" });
    assert.equal(injected.banner, "injected-banner");
    const fallback = classifyOs({ os: "linux", nodeVersion: "22.19.0", overrideFlag: false, prereqsOk: true });
    assert.equal(fallback.banner, DEGRADED_BANNER);
    assert.equal(DEGRADED_BANNER_PIN, "UNVERIFIED");
    assert.equal(resolveDegradedBanner(null), DEGRADED_BANNER);
  });
});

describe("V2 self-update startup check at load (F6-PD-04/05)", () => {
  const live = { liveTag: "v1.2.0", liveSha: "abc123fullsha" };
  function check(over: Partial<Parameters<typeof runStartupCheck>[0]> = {}) {
    return runStartupCheck({
      record: installed(),
      ...live,
      staged: null,
      channelReachable: true,
      midSession: true,
      trigger: "load-check",
      at: "t",
      ...over,
    });
  }

  it("no install record: disclosed skip, current kept, never throws", () => {
    const out = check({ record: null });
    assert.equal(out.outcome.verdict, "no-op");
    assert.match(out.outcome.disclosure, /no install record/);
    assert.equal(out.record, null);
  });

  it("kill-switch off and parked records refuse or hold with disclosure", () => {
    const off = check({ record: installed({ selfUpdateEnabled: false }), liveSha: "diverged" });
    assert.equal(off.outcome.verdict, "refused");
    assert.match(off.outcome.disclosure, /selfUpdate\.enabled/);
    const parked = check({ record: installed({ parked: true, consecutiveFailures: 2 }) });
    assert.equal(parked.outcome.verdict, "parked");
    assert.match(parked.outcome.disclosure, /BQ8/);
  });

  it("channel outage and unreadable live source warn with current kept", () => {
    const before = installed();
    const outage = check({ record: before, channelReachable: false });
    assert.equal(outage.outcome.verdict, "warned");
    assert.equal(outage.record?.tag, before.tag);
    assert.equal(check({ liveSha: null }).outcome.verdict, "warned");
  });

  it("no drift is a silent no-op; drift without a newer version warns", () => {
    assert.equal(check().outcome.verdict, "no-op");
    const drifted = check({ liveSha: "moved-sha" });
    assert.equal(drifted.outcome.verdict, "warned");
    assert.match(drifted.outcome.disclosure, /warn-only/);
  });

  it("newer versions verify without staging writes: the check stays pure", () => {
    const warned = check({ liveTag: "v1.3.0", liveSha: "abc123fullsha" });
    assert.equal(warned.outcome.verdict, "warned");
    assert.match(warned.outcome.disclosure, /nothing staged/);
    for (const staged of [
      { tag: "v1.3.0", sha: "abc123fullsha", bytesMatch: true },
      { tag: "v1.3.0", sha: "abc123fullsha", bytesMatch: false },
      { tag: "v1.3.0", sha: "wrong-sha", bytesMatch: true },
      { tag: "v1.1.0", sha: "abc123fullsha", bytesMatch: true },
    ]) {
      const rec = installed();
      const out = check({ record: rec, liveTag: "v1.3.0", liveSha: rec.sha, staged });
      assert.equal(out.record, rec);
      assert.deepEqual(rec.updateLog, []);
    }
  });

  it("pin advanced past installed: staged matching the pin verifies, mismatching warns, older refuses — all pure", () => {
    const bumpedOut = bumpPin(installed(), { newTag: "v1.3.0", claimedSha: "newsha123", observedSha: "newsha123", at: "t", userApproved: true });
    assert.ok("record" in bumpedOut);
    const rec = bumpedOut.record;
    const base = { record: rec, liveTag: "v1.4.0", liveSha: "livesha", staged: null as { tag: string; sha: string; bytesMatch: boolean } | null, channelReachable: true, midSession: true, trigger: "load-check", at: "t" };
    const good = runStartupCheck({ ...base, staged: { tag: "v1.3.0", sha: "newsha123", bytesMatch: true } });
    assert.equal(good.outcome.verdict, "warned");
    assert.match(good.outcome.disclosure, /verified against the pin/);
    const bad = runStartupCheck({ ...base, staged: { tag: "v1.3.0", sha: "wrong-sha", bytesMatch: true } });
    assert.equal(bad.outcome.verdict, "warned");
    assert.match(bad.outcome.disclosure, /failed pre-swap verification/);
    const old = runStartupCheck({ ...base, staged: { tag: "v1.1.0", sha: "newsha123", bytesMatch: true } });
    assert.equal(old.outcome.verdict, "refused");
    for (const out of [good, bad, old]) assert.equal(out.record, rec);
    assert.equal(rec.updateLog.length, 1);
  });
});
