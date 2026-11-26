// dispatch-fvd: automatic first-session bootstrap for the V2 plugin.
//
// Authority: user decision 2026-11-18 (fresh projects get Beads + F9 init
// automatically on the first primary session, no prompt) +
// docs/features/bootstrap-init.md (F9-BS-01 … F9-BS-14). Covers the V2
// session-bootstrap module (fresh/existing/nested/below-floor/idempotent
// passes) plus the plugin wiring (primary triggers, subagent and
// no-directory skip, errors caught).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  bootstrapSessionIDForEvent,
  maybeBootstrapForSession,
  noteBootstrapSeen,
  readBootstrapParks,
  resetBootstrapSeenForTests,
  resolveBootstrapCwd,
  setSessionBootstrapRunnerForTests,
  type BootstrapRunner,
} from "../v2/session-bootstrap.js";
import { setupDispatchPlugin, type DispatchHostContext, type HostSessionEvent } from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import {
  ADVICE_BEGIN,
  ADVICE_END,
  PLUGIN_BEGIN,
  PLUGIN_END,
} from "../pi-bootstrap.js";

const ROOT = "/workspace";

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "dispatch-v2-bootstrap-"));
}

function cleanup(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

interface FakeOptions {
  gitRepo?: boolean;
  nested?: boolean;
  gitInitOk?: boolean;
  bd?: string | null;
  dolt?: string | null;
  bdInitOk?: boolean;
  throwOn?: string | null;
}

function makeFake(o: FakeOptions = {}): { runner: BootstrapRunner; calls: string[] } {
  const calls: string[] = [];
  const maybeThrow = (name: string): void => {
    if (o.throwOn === name) throw new Error(`fake ${name} threw`);
  };
  // Stateful like a real root: a successful gitInit creates the repo, so a
  // later pass observes gitRepoPresent true (idempotent rerun skips step 1).
  let repo = o.gitRepo ?? false;
  const runner: BootstrapRunner = {
    gitRepoPresent(): boolean {
      calls.push("gitRepoPresent");
      maybeThrow("gitRepoPresent");
      return repo;
    },
    nestedInsideRepo(): boolean {
      calls.push("nestedInsideRepo");
      maybeThrow("nestedInsideRepo");
      return o.nested ?? false;
    },
    gitInit(): boolean {
      calls.push("gitInit");
      const ok = o.gitInitOk ?? true;
      if (ok) repo = true;
      return ok;
    },
    bdVersion(): string | null {
      calls.push("bdVersion");
      maybeThrow("bdVersion");
      return o.bd === undefined ? "0.59.0" : o.bd;
    },
    doltVersion(): string | null {
      calls.push("doltVersion");
      maybeThrow("doltVersion");
      return o.dolt === undefined ? "2.1.0" : o.dolt;
    },
    bdInit(cwd: string): boolean {
      calls.push("bdInit");
      if (o.bdInitOk === false) return false;
      mkdirSync(join(cwd, ".beads"), { recursive: true });
      writeFileSync(join(cwd, ".beads", "config.yaml"), "fake: true\n", "utf-8");
      return true;
    },
  };
  return { runner, calls };
}

function runFresh(
  dir: string,
  runner: BootstrapRunner,
): { asks: string[]; disclosures: string[]; report: ReturnType<typeof maybeBootstrapForSession> } {
  const asks: string[] = [];
  const disclosures: string[] = [];
  const report = maybeBootstrapForSession({
    cwd: dir,
    runner,
    version: "9.9.9",
    today: "2026-11-18",
    disclose: (m) => void disclosures.push(m),
    ask: (m) => {
      asks.push(m);
      return false;
    },
  });
  return { asks, disclosures, report };
}

describe("dispatch-fvd UNIT: fresh project bootstraps with no prompt", () => {
  it("fresh temp project: .beads created, AGENTS blocks appended, state + .gitignore written, no ask", () => {
    const dir = tempDir();
    try {
      const { runner, calls } = makeFake();
      const { asks, report } = runFresh(dir, runner);
      assert.ok(calls.includes("bdInit"), "bdInit runs on a fresh project");
      assert.ok(existsSync(join(dir, ".beads")), ".beads created");
      const agents = readFileSync(join(dir, "AGENTS.md"), "utf-8");
      for (const marker of [PLUGIN_BEGIN, PLUGIN_END, ADVICE_BEGIN, ADVICE_END]) {
        assert.ok(agents.includes(marker), `AGENTS.md carries ${marker}`);
      }
      assert.ok(agents.includes("dispatch 9.9.9 2026-11-18"), "provenance line pins version + date");
      const gitignore = readFileSync(join(dir, ".gitignore"), "utf-8");
      assert.ok(gitignore.includes("# Added by dispatch bootstrap (F9-BS-06)"), "gitignore marker written");
      assert.ok(gitignore.includes(".opencode/dispatch-bootstrap.json"), "gitignore covers the V2 state file");
      assert.ok(existsSync(join(dir, ".opencode", "dispatch-bootstrap.json")), "V2 state file written");
      assert.equal(existsSync(join(dir, ".pi")), false, "no V1 `.pi` directory is created");
      assert.deepEqual(asks, [], "first pass never asks");
      const byStep = new Map(report.steps.map((s) => [s.step, s.status]));
      assert.equal(byStep.get("step1-git"), "ran");
      assert.equal(byStep.get("step2-settings"), "skipped-setup", "V1-only settings step skips");
      assert.equal(byStep.get("step3-beads"), "ran");
      assert.equal(byStep.get("step4-agents"), "ran");
    } finally {
      cleanup(dir);
    }
  });

  it("existing non-empty .beads skips bdInit but still appends the advice block", () => {
    const dir = tempDir();
    try {
      mkdirSync(join(dir, ".beads"), { recursive: true });
      writeFileSync(join(dir, ".beads", "config.yaml"), "existing: true\n", "utf-8");
      const { runner, calls } = makeFake();
      const { report } = runFresh(dir, runner);
      assert.ok(!calls.includes("bdInit"), "bdInit skipped when .beads exists and is non-empty");
      assert.ok(readFileSync(join(dir, "AGENTS.md"), "utf-8").includes(ADVICE_BEGIN));
      const byStep = new Map(report.steps.map((s) => [s.step, s.status]));
      assert.equal(byStep.get("step3-beads"), "ran", "advice leg still runs");
    } finally {
      cleanup(dir);
    }
  });

  it("second pass writes nothing: identical files, no git/bd calls, all steps skip", () => {
    const dir = tempDir();
    try {
      const first = makeFake();
      runFresh(dir, first.runner);
      const agentsBefore = readFileSync(join(dir, "AGENTS.md"), "utf-8");
      const ignoreBefore = readFileSync(join(dir, ".gitignore"), "utf-8");
      const stateBefore = readFileSync(join(dir, ".opencode", "dispatch-bootstrap.json"), "utf-8");
      first.calls.length = 0;
      const { asks, report } = runFresh(dir, first.runner);
      assert.equal(readFileSync(join(dir, "AGENTS.md"), "utf-8"), agentsBefore, "AGENTS.md byte-identical");
      assert.equal(readFileSync(join(dir, ".gitignore"), "utf-8"), ignoreBefore, ".gitignore byte-identical");
      assert.equal(
        readFileSync(join(dir, ".opencode", "dispatch-bootstrap.json"), "utf-8"),
        stateBefore,
        "state byte-identical",
      );
      assert.ok(!first.calls.includes("bdInit"), "no bdInit on rerun");
      assert.ok(!first.calls.includes("gitInit"), "no gitInit on rerun");
      assert.deepEqual(asks, [], "idempotent rerun never asks");
      for (const step of report.steps) {
        assert.equal(step.status, "skipped-setup", `${step.step} skips when set up`);
      }
    } finally {
      cleanup(dir);
    }
  });

  it("nested repo skips gitInit with zero git writes while later steps continue", () => {
    const dir = tempDir();
    try {
      const { runner, calls } = makeFake({ gitRepo: false, nested: true });
      const { report } = runFresh(dir, runner);
      assert.ok(!calls.includes("gitInit"), "zero git writes inside a nested repo");
      const step1 = report.steps.find((s) => s.step === "step1-git");
      assert.equal(step1?.status, "skipped-nested");
      assert.ok(readFileSync(join(dir, "AGENTS.md"), "utf-8").includes(PLUGIN_BEGIN), "step 4 continues");
      assert.ok(existsSync(join(dir, ".beads")), "step 3 continues");
    } finally {
      cleanup(dir);
    }
  });

  it("missing bd parks visibly after the retry cap without ever throwing", () => {
    const dir = tempDir();
    try {
      const { runner } = makeFake({ bd: null, dolt: null });
      let report = runFresh(dir, runner).report;
      report = runFresh(dir, runner).report;
      report = runFresh(dir, runner).report;
      const parked = report.parks.find((p) => p.step === "step3-beads");
      assert.ok(parked !== undefined, "step3 parks after 3 failures");
      assert.equal(parked.visible, true);
      assert.equal(parked.readsAsSetup, false);
      // Independent continuation: step 4 still appended its block on pass 1.
      assert.ok(readFileSync(join(dir, "AGENTS.md"), "utf-8").includes(PLUGIN_BEGIN));
      assert.deepEqual(readBootstrapParks(dir).map((p) => p.step), ["step3-beads"]);
    } finally {
      cleanup(dir);
    }
  });

  it("below-floor bd parks visibly without throwing", () => {
    const dir = tempDir();
    try {
      const { runner } = makeFake({ bd: "0.1.0", dolt: "2.1.0" });
      let report = runFresh(dir, runner).report;
      report = runFresh(dir, runner).report;
      report = runFresh(dir, runner).report;
      assert.ok(report.parks.some((p) => p.step === "step3-beads"), "below-floor bd parks");
    } finally {
      cleanup(dir);
    }
  });
});

describe("dispatch-fvd UNIT: trigger predicate and cwd resolution", () => {
  it("fires for root sessions unless a subagent seat is present: parentID or writer/seeker/expert skip", () => {
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s1", agent: "dispatcher" }), "s1");
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s2", agent: "plan" }), "s2", "plan root fires");
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s3", agent: "build" }), "s3");
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s4", parentID: "p", agent: "writer" }), null, "subagent skips");
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s5", agent: "writer" }), null, "writer seat defense");
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s5b", agent: "seeker" }), null, "seeker seat defense");
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s5c", agent: "expert" }), null, "expert seat defense");
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s6" }), "s6", "no-agent root fires (production case)");
    assert.equal(
      bootstrapSessionIDForEvent({ sessionID: "s7", agent: "title" }),
      "s7",
      "root internal may initialize (project-scoped idempotent)",
    );
    assert.equal(bootstrapSessionIDForEvent({ sessionID: "s8", parentID: "p" }), null, "child without agent still skips");
    assert.equal(bootstrapSessionIDForEvent({ agent: "dispatcher" }), null, "missing id skips");
  });

  it("run-once guard fires a single time per session", () => {
    resetBootstrapSeenForTests();
    try {
      assert.equal(noteBootstrapSeen("once-1"), true);
      assert.equal(noteBootstrapSeen("once-1"), false);
      assert.equal(noteBootstrapSeen("once-2"), true);
    } finally {
      resetBootstrapSeenForTests();
    }
  });

  it("resolves cwd from data.directory, data.info.directory, then getSession", async () => {
    assert.equal(await resolveBootstrapCwd({ directory: "/a" }, {}), "/a");
    assert.equal(await resolveBootstrapCwd({ info: { directory: "/b" } }, {}), "/b");
    assert.equal(
      await resolveBootstrapCwd({ sessionID: "s" }, { getSession: () => ({ directory: "/c" }) }),
      "/c",
    );
    assert.equal(await resolveBootstrapCwd({ sessionID: "s" }, {}), undefined, "no source skips");
    assert.equal(
      await resolveBootstrapCwd({ sessionID: "s" }, { getSession: () => undefined }),
      undefined,
      "unknown session skips",
    );
  });

  it("resolves cwd from event location+subpath when getSession has no directory (real seven-key shape)", async () => {
    const dir = tempDir();
    try {
      const data = {
        sessionID: "real-loc-1",
        projectID: "proj-real",
        location: dir,
        subpath: "",
        slug: "real-slug",
        model: "real-model",
        version: "1.0.0",
      };
      assert.equal(
        await resolveBootstrapCwd(data, { getSession: async () => ({ sessionID: "real-loc-1", agent: "dispatcher" }) }),
        dir,
        "absolute location with empty subpath resolves without any directory",
      );
      assert.equal(
        await resolveBootstrapCwd(
          { ...data, sessionID: "real-loc-2", subpath: "sub" },
          { getSession: async () => ({}) },
        ),
        join(dir, "sub"),
        "relative subpath joins under the absolute location",
      );
    } finally {
      cleanup(dir);
    }
  });

  it("resolves location-as-object (directory/path) with subpath", async () => {
    const dir = tempDir();
    try {
      assert.equal(
        await resolveBootstrapCwd(
          { sessionID: "o1", location: { directory: dir }, subpath: "" },
          { getSession: async () => ({}) },
        ),
        dir,
        "object location with directory resolves",
      );
      assert.equal(
        await resolveBootstrapCwd({ sessionID: "o2", location: { path: dir }, subpath: "sub" }, {}),
        join(dir, "sub"),
        "object location with path + subpath resolves",
      );
      assert.equal(
        await resolveBootstrapCwd({ sessionID: "r1", location: "relative/dir", subpath: "" }, {}),
        undefined,
        "relative base never resolves",
      );
    } finally {
      cleanup(dir);
    }
  });

  it("never uses process.cwd and never resolves outside an absolute base", async () => {
    const originalCwd = process.cwd;
    let cwdCalls = 0;
    (process as unknown as { cwd: () => string }).cwd = () => {
      cwdCalls += 1;
      throw new Error("process.cwd must not be used");
    };
    try {
      const dir = tempDir();
      try {
        const ok = await resolveBootstrapCwd(
          {
            sessionID: "nocwd-1",
            projectID: "proj-real",
            location: dir,
            subpath: "",
            slug: "s",
            model: "m",
            version: "1",
          },
          { getSession: async () => ({}) },
        );
        assert.equal(ok, dir);
        assert.equal(cwdCalls, 0, "absolute location resolves without process.cwd");
        assert.equal(await resolveBootstrapCwd({ sessionID: "nocwd-2" }, {}), undefined, "no source skips");
        assert.equal(
          await resolveBootstrapCwd({ sessionID: "nocwd-3", location: "rel", subpath: "sub" }, {}),
          undefined,
          "relative location skips without cwd fallback",
        );
      } finally {
        cleanup(dir);
      }
    } finally {
      (process as unknown as { cwd: () => string }).cwd = originalCwd;
    }
  });
});

describe("dispatch-fvd WIRING: plugin runs bootstrap on primary session.created", () => {
  function flushEvents(): Promise<void> {
    return new Promise((resolve) => setImmediate(() => setImmediate(() => resolve())));
  }

  interface WireHarness {
    emit: (event: HostSessionEvent) => Promise<void>;
    kinds: () => string[];
    withSessionID: (kind: string, sessionID: string) => number;
  }

  async function wireHarness(ctxOver: Partial<DispatchHostContext> = {}): Promise<WireHarness> {
    const lines: string[] = [];
    const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(): void {},
        onHostEvent(_types, listener): void {
          hosts.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
        ...ctxOver,
      },
      new MemoryGrantRegistry(),
      ROOT,
    );
    const emitHost = hosts[0] as (event: HostSessionEvent) => void | Promise<void>;
    const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
      lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
    return {
      emit: async (event: HostSessionEvent): Promise<void> => {
        await emitHost(event);
        await flushEvents();
        await flushEvents();
      },
      kinds: () => parsed().map((p) => p.kind),
      withSessionID: (kind: string, sessionID: string): number =>
        parsed().filter((p) => p.kind === kind && p.data["sessionID"] === sessionID).length,
    };
  }

  it("primary plan session triggers bootstrap; repeat and subagent do not; no-directory skips", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const subDir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness();
      await h.emit({ type: "session.created", data: { sessionID: "plan-1", agent: "plan", directory: dir } });
      assert.equal(h.withSessionID("bootstrap.completed", "plan-1"), 1, "primary plan triggers");
      assert.ok(existsSync(join(dir, ".beads")), ".beads bootstrapped through the plugin");
      await h.emit({ type: "session.created", data: { sessionID: "plan-1", agent: "plan", directory: dir } });
      assert.equal(h.withSessionID("bootstrap.completed", "plan-1"), 1, "second event for the session is a no-op");
      await h.emit({
        type: "session.created",
        data: { sessionID: "child-1", parentID: "plan-1", agent: "writer", directory: subDir },
      });
      assert.equal(h.withSessionID("bootstrap.completed", "child-1"), 0, "subagent session skips");
      assert.equal(existsSync(join(subDir, "AGENTS.md")), false, "subagent writes nothing");
      await h.emit({ type: "session.created", data: { sessionID: "nodir-1", agent: "dispatcher" } });
      assert.equal(h.withSessionID("bootstrap.skipped", "nodir-1"), 1, "no-directory logs a skip");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
      cleanup(subDir);
    }
  });

  // Real host shape (EARLY-4MW3-RUN3-G2:124-125, pilot T1:169): the seven
  // session.created keys with no agent/parentID/directory. The trigger must
  // enrich via getSession before applying the primary predicate.
  function realShape(sessionID: string): Record<string, unknown> {
    return {
      sessionID,
      projectID: "proj-real",
      location: "/tmp/real-location",
      subpath: "",
      slug: "real-slug",
      model: "real-model",
      version: "1.0.0",
    };
  }

  it("real shape + getSession dispatcher fires the bootstrap", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      // Absent parentID key is runtime-equivalent to parentID: undefined
      // (exactOptionalPropertyTypes forbids the explicit literal).
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-1", agent: "dispatcher", directory: dir }),
      });
      await h.emit({ type: "session.created", data: realShape("real-1") });
      assert.equal(h.withSessionID("bootstrap.completed", "real-1"), 1, "real-shape dispatcher fires via getSession");
      assert.ok(existsSync(join(dir, ".beads")), ".beads bootstrapped through enrichment");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
    }
  });

  it("shape with no directory and no resolvable location skips visibly with BOOTSTRAP-NO-DIRECTORY", async () => {
    resetBootstrapSeenForTests();
    try {
      const h = await wireHarness();
      // No directory, no location, no getSession: nothing resolves, so the
      // handler logs a skip. (An absolute event location now resolves without
      // getSession and fires — covered by the location-fallback wiring tests.)
      await h.emit({ type: "session.created", data: { sessionID: "real-nodir-1" } });
      assert.equal(h.withSessionID("bootstrap.skipped", "real-nodir-1"), 1, "unresolvable shape logs a skip");
      assert.equal(h.withSessionID("bootstrap.completed", "real-nodir-1"), 0, "unresolvable shape never fires");
    } finally {
      resetBootstrapSeenForTests();
    }
  });

  it("real shape with subagent parentID via getSession skips silently", async () => {
    resetBootstrapSeenForTests();
    const subDir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-child-1", agent: "writer", parentID: "real-parent-1", directory: subDir }),
      });
      await h.emit({ type: "session.created", data: realShape("real-child-1") });
      assert.equal(h.withSessionID("bootstrap.completed", "real-child-1"), 0, "enriched subagent never fires");
      assert.equal(h.withSessionID("bootstrap.skipped", "real-child-1"), 0, "known subagent skips silently");
      assert.equal(existsSync(join(subDir, "AGENTS.md")), false, "subagent writes nothing");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(subDir);
    }
  });

  it("real shape with primary plan via getSession fires the bootstrap", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-plan-1", agent: "plan", directory: dir }),
      });
      await h.emit({ type: "session.created", data: realShape("real-plan-1") });
      assert.equal(h.withSessionID("bootstrap.completed", "real-plan-1"), 1, "real-shape plan fires via getSession");
      assert.ok(existsSync(join(dir, ".beads")), ".beads bootstrapped through enrichment");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
    }
  });

  it("real shape + getSession root without agent fires (production case)", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-noagent-1", directory: dir }),
      });
      await h.emit({ type: "session.created", data: realShape("real-noagent-1") });
      assert.equal(h.withSessionID("bootstrap.completed", "real-noagent-1"), 1, "production no-agent root fires");
      assert.ok(existsSync(join(dir, ".beads")), ".beads bootstrapped without any agent");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
    }
  });

  it("real shape + getSession child parentID skips silently without agent", async () => {
    resetBootstrapSeenForTests();
    const subDir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-child-noagent-1", parentID: "real-parent-1", directory: subDir }),
      });
      await h.emit({ type: "session.created", data: realShape("real-child-noagent-1") });
      assert.equal(h.withSessionID("bootstrap.completed", "real-child-noagent-1"), 0, "child never fires");
      assert.equal(h.withSessionID("bootstrap.skipped", "real-child-noagent-1"), 0, "child skips silently");
      assert.equal(existsSync(join(subDir, "AGENTS.md")), false, "child writes nothing");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(subDir);
    }
  });

  it("root writer skips silently while root plan fires (seat defense)", async () => {
    resetBootstrapSeenForTests();
    const planDir = tempDir();
    const writerDir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness();
      await h.emit({ type: "session.created", data: { sessionID: "writer-root-1", agent: "writer", directory: writerDir } });
      assert.equal(h.withSessionID("bootstrap.completed", "writer-root-1"), 0, "writer root never fires");
      assert.equal(h.withSessionID("bootstrap.skipped", "writer-root-1"), 0, "writer skips silently");
      assert.equal(existsSync(join(writerDir, "AGENTS.md")), false, "writer writes nothing");
      await h.emit({ type: "session.created", data: { sessionID: "plan-root-1", agent: "plan", directory: planDir } });
      assert.equal(h.withSessionID("bootstrap.completed", "plan-root-1"), 1, "plan root fires");
      assert.ok(existsSync(join(planDir, ".beads")), ".beads bootstrapped for plan root");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(planDir);
      cleanup(writerDir);
    }
  });

  it("second plugin pass for the same root writes nothing", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-noagent-2", directory: dir }),
      });
      await h.emit({ type: "session.created", data: realShape("real-noagent-2") });
      assert.equal(h.withSessionID("bootstrap.completed", "real-noagent-2"), 1, "first pass fires");
      const agentsBefore = readFileSync(join(dir, "AGENTS.md"), "utf-8");
      const ignoreBefore = readFileSync(join(dir, ".gitignore"), "utf-8");
      const stateBefore = readFileSync(join(dir, ".opencode", "dispatch-bootstrap.json"), "utf-8");
      await h.emit({ type: "session.created", data: realShape("real-noagent-2") });
      assert.equal(h.withSessionID("bootstrap.completed", "real-noagent-2"), 1, "second event is a no-op");
      assert.equal(readFileSync(join(dir, "AGENTS.md"), "utf-8"), agentsBefore, "AGENTS.md byte-identical");
      assert.equal(readFileSync(join(dir, ".gitignore"), "utf-8"), ignoreBefore, ".gitignore byte-identical");
      assert.equal(
        readFileSync(join(dir, ".opencode", "dispatch-bootstrap.json"), "utf-8"),
        stateBefore,
        "state byte-identical",
      );
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
    }
  });

  it("bootstrap errors are caught and logged, never thrown from the handler", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const { runner } = makeFake({ throwOn: "bdVersion" });
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness();
      await h.emit({ type: "session.created", data: { sessionID: "boom-1", agent: "dispatcher", directory: dir } });
      assert.equal(h.withSessionID("bootstrap.failed", "boom-1"), 1, "failure is caught and logged");
      assert.equal(h.withSessionID("bootstrap.completed", "boom-1"), 0);
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
    }
  });

  it("real shape location bootstraps into the temp dir with no getSession directory (no cwd, no outside writes)", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    const cwdBefore = process.cwd();
    const originalCwd = process.cwd;
    let cwdCalls = 0;
    (process as unknown as { cwd: () => string }).cwd = () => {
      cwdCalls += 1;
      return cwdBefore;
    };
    try {
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-loc-wire-1", agent: "dispatcher" }),
      });
      await h.emit({
        type: "session.created",
        data: {
          sessionID: "real-loc-wire-1",
          projectID: "proj-real",
          location: dir,
          subpath: "",
          slug: "real-slug",
          model: "real-model",
          version: "1.0.0",
        },
      });
      assert.equal(h.withSessionID("bootstrap.completed", "real-loc-wire-1"), 1, "location fallback fires");
      assert.ok(existsSync(join(dir, ".beads")), ".beads lands in the temp location dir");
      assert.ok(existsSync(join(dir, "AGENTS.md")), "AGENTS.md lands in the temp location dir");
      assert.ok(
        existsSync(join(dir, ".opencode", "dispatch-bootstrap.json")),
        "state lands in the temp location dir",
      );
      assert.equal(cwdCalls, 0, "wiring never calls process.cwd");
    } finally {
      (process as unknown as { cwd: () => string }).cwd = originalCwd;
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
    }
  });

  it("location-as-object via wiring bootstraps into the temp dir", async () => {
    resetBootstrapSeenForTests();
    const dir = tempDir();
    const { runner } = makeFake();
    setSessionBootstrapRunnerForTests(runner);
    try {
      const h = await wireHarness({
        getSession: async () => ({ sessionID: "real-loc-obj-1" }),
      });
      await h.emit({
        type: "session.created",
        data: {
          sessionID: "real-loc-obj-1",
          projectID: "proj-real",
          location: { directory: dir },
          subpath: "",
          slug: "s",
          model: "m",
          version: "1.0.0",
        },
      });
      assert.equal(h.withSessionID("bootstrap.completed", "real-loc-obj-1"), 1, "object location fires");
      assert.ok(existsSync(join(dir, ".beads")), ".beads lands in temp dir for object location");
      assert.ok(existsSync(join(dir, "AGENTS.md")), "AGENTS.md lands in temp dir for object location");
    } finally {
      setSessionBootstrapRunnerForTests(null);
      resetBootstrapSeenForTests();
      cleanup(dir);
    }
  });
});
