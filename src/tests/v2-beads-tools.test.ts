// dispatch-b3h: the six beads read tools in the V2 surface — seat matrix,
// exact bd args, and the live-verify parsing cases behind the execution
// contract. Authority mirrors V1 toolAuthority wording (FIND-1).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolExecuteContext,
} from "../v2/tools.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BeadOperationLedger } from "../v2/beads.js";

function ctxFor(agent: string): DispatchToolExecuteContext {
  return { sessionID: "parent-1", agent };
}

function readDefs(services: Record<string, unknown>): {
  defs: DispatchToolDefinition[];
  calls: string[][];
} {
  const defs: DispatchToolDefinition[] = [];
  const calls: string[][] = [];
  const runner = {
    run(args: readonly string[], _cwd: string): { ok: boolean; out: string } {
      void _cwd;
      const list = [...args];
      calls.push(list);
      if (list[0] === "show") {
        return {
          ok: true,
          out: JSON.stringify([
            { id: "bd-1", title: "t", status: "open", priority: 1, assignee: null, created_at: 0, dependencies: [] },
          ]),
        };
      }
      return { ok: true, out: `{\"args\":${JSON.stringify(list)}}` };
    },
  };
  const locks = {
    tryAcquire: (_id: string) => true,
    release: (_id: string) => undefined,
  };
  registerDispatchTools({ add: (d) => void defs.push(d) }, {
    ...(services as Parameters<typeof registerDispatchTools>[1]),
    ...(services["withRuntime"] === true ? { beadsRuntime: { runner, cwd: "/work", locks } } : {}),
  });
  return { defs, calls };
}

function byName(defs: DispatchToolDefinition[], name: string): DispatchToolDefinition {
  const found = defs.find((d) => d.name === name);
  assert.ok(found !== undefined, `tool ${name} registered`);
  return found;
}

describe("dispatch-b3h TOOLS: the six reads register", () => {
  it("all six read defs register under the dispatch namespace", async () => {
    const { defs } = readDefs({ withRuntime: true });
    for (const name of ["beads_show", "beads_list", "beads_ready", "beads_blocked", "beads_search", "beads_memories"]) {
      const def = byName(defs, name);
      assert.deepEqual(def.options, { namespace: "dispatch", codemode: false });
    }
  });
});

describe("dispatch-b3h TOOLS: seat matrix via fake runtime", () => {
  it("dispatcher beads_show is allowed with the exact bd args", async () => {
    const { defs, calls } = readDefs({ withRuntime: true });
    const out = await byName(defs, "beads_show").execute({ id: "bd-1" }, ctxFor("dispatcher"));
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["ok"], true);
    assert.deepEqual(calls.find((c) => c[0] === "show"), ["show", "bd-1", "--json"]);
  });

  it("seeker beads_show is allowed (scoped read grant)", async () => {
    const { defs } = readDefs({ withRuntime: true });
    const out = await byName(defs, "beads_show").execute({ id: "bd-1" }, ctxFor("seeker"));
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["ok"], true);
  });

  it("seeker beads_search refuses with the V1 wording", async () => {
    const { defs } = readDefs({ withRuntime: true });
    const out = await byName(defs, "beads_search").execute({ query: "ready" }, ctxFor("seeker"));
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["refused"], true);
    assert.equal(payload["reason"], "seeker holds no beads_search read: outside its seat toolset (FIND-1)");
  });

  it("unseated agent refuses DISPATCH-CALLER-DENIED", async () => {
    const { defs } = readDefs({ withRuntime: true });
    const out = await byName(defs, "beads_show").execute({ id: "bd-1" }, ctxFor("custom-agent"));
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["refused"], true);
    assert.equal(payload["reason"], "DISPATCH-CALLER-DENIED");
  });

  it("runtime unbound refuses BEADS-RUNTIME-UNBOUND", async () => {
    const { defs } = readDefs({});
    const out = await byName(defs, "beads_show").execute({ id: "bd-1" }, ctxFor("dispatcher"));
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["ok"], false);
    assert.equal(payload["reason"], "BEADS-RUNTIME-UNBOUND");
  });

  it("bd failure surfaces the V1 manual-refresh wording", async () => {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {
      beadsRuntime: {
        runner: { run: () => ({ ok: false, out: "boom" }) },
        cwd: "/work",
        locks: { tryAcquire: () => true, release: () => undefined },
      },
    });
    const out = await byName(defs, "beads_show").execute({ id: "bd-1" }, ctxFor("dispatcher"));
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["ok"], false);
    assert.match(String(payload["output"]), /error: tracker read failed for beads_show: boom/);
    assert.match(String(payload["output"]), /manual refresh stays available independent of the retry cap/);
  });
});

describe("dispatch-b3h-fic TOOLS: verifyStore parsing cases through close", () => {
  async function closeWithShow(
    showOut: { ok: boolean; out: string },
  ): Promise<{ payload: Record<string, unknown>; ledger: BeadOperationLedger }> {
    const ledger = new BeadOperationLedger();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {
      beads: ledger,
      beadsRuntime: {
        runner: {
          run: (args: readonly string[]) => ([...args][0] === "show" ? showOut : { ok: true, out: "closed" }),
        },
        cwd: "/work",
        locks: { tryAcquire: () => true, release: () => undefined },
      },
    });
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-1", issueId: "bd-9" },
      ctxFor("dispatcher"),
    );
    return { payload: JSON.parse(out.content) as Record<string, unknown>, ledger };
  }

  it("no-match show output parks with the live-state-unknown wording", async () => {
    const { payload, ledger } = await closeWithShow({ ok: true, out: "[]" });
    const execution = payload["execution"] as Record<string, unknown>;
    assert.match(String(execution["output"]), /^park: live state unknown/);
    assert.equal(execution["confirm"], "BEADS-MAY-RETRY");
    assert.deepEqual(ledger.snapshot().operations, { "op-1": "confirmed-nonexecution" });
  });

  it("transport error refuses with the tracker-unreachable wording", async () => {
    const { payload, ledger } = await closeWithShow({ ok: false, out: "bd show failed" });
    const execution = payload["execution"] as Record<string, unknown>;
    assert.match(String(execution["output"]), /refuse: tracker unreachable for beads_close on bd-9/);
    assert.equal(execution["confirm"], "BEADS-MAY-RETRY");
    assert.deepEqual(ledger.snapshot().operations, { "op-1": "confirmed-nonexecution" });
  });
});

describe("dispatch-b3h-fic FIX: cwdFor routing + ambiguous create boundary + ledger read", () => {
  it("cwdFor(sessionID) routes runner cwd with cwd fallback", async () => {
    const defs: DispatchToolDefinition[] = [];
    const seen: string[] = [];
    const seenSessionIDs: (string | undefined)[] = [];
    const ctx = ctxFor("dispatcher");
    registerDispatchTools({ add: (d) => void defs.push(d) }, {
      beadsRuntime: {
        runner: {
          run: (args: readonly string[], cwd: string) => {
            seen.push(cwd);
            void args;
            return { ok: true, out: "[]" };
          },
        },
        cwd: "/fallback",
        cwdFor: async (sessionID: string) => {
          seenSessionIDs.push(sessionID);
          return "/session-root";
        },
        locks: { tryAcquire: () => true, release: () => undefined },
      },
    });
    const found = defs.find((d) => d.name === "beads_show");
    assert.ok(found !== undefined);
    await found.execute({ id: "bd-1" }, ctx);
    assert.deepEqual(seenSessionIDs, ["parent-1"]);
    assert.deepEqual(seen, ["/session-root"]);
  });
  it("bd create failure confirms ambiguous and parks", async () => {
    const ledger = new BeadOperationLedger();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {
      beads: ledger,
      beadsRuntime: {
        runner: { run: () => ({ ok: false, out: "boom" }) },
        cwd: "/work",
        locks: { tryAcquire: () => true, release: () => undefined },
      },
    });
    const found = defs.find((d) => d.name === "bead");
    assert.ok(found !== undefined);
    const out = await found.execute(
      { mutation: "create", tracker: "reachable", operationId: "op-c1", title: "t" },
      ctxFor("dispatcher"),
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    const execution = payload["execution"] as Record<string, unknown>;
    assert.equal(execution["confirm"], "BEADS-PARK-AMBIGUOUS");
    assert.deepEqual(ledger.snapshot().operations, { "op-c1": "ambiguous" });
    assert.equal(ledger.read("op-c1"), "ambiguous");
    assert.equal(ledger.read("op-missing"), undefined);
  });
});

describe("dispatch-b3h-fic NOTE14(h)(k): read args + empty/manual-refresh wording", () => {
  it("(h) beads_list builds --all/-s/-a/-n in V1 order", async () => {
    const { defs, calls } = readDefs({ withRuntime: true });
    const out = await byName(defs, "beads_list").execute(
      { status: "open", assignee: "amy", limit: 5, all: true },
      ctxFor("dispatcher"),
    );
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["ok"], true);
    assert.deepEqual(calls.find((c) => c[0] === "list"), ["list", "--json", "--all", "-s", "open", "-a", "amy", "-n", "5"]);
  });
  it("(h) beads_ready passes the limit through to the V1 limit branch", async () => {
    const { defs, calls } = readDefs({ withRuntime: true });
    await byName(defs, "beads_ready").execute({ limit: 2 }, ctxFor("dispatcher"));
    assert.deepEqual(calls.find((c) => c[0] === "ready"), ["ready", "--json"]);
  });
  it("(h) beads_search and beads_memories build the V1 query forms", async () => {
    const { defs, calls } = readDefs({ withRuntime: true });
    await byName(defs, "beads_search").execute({ query: "ready" }, ctxFor("dispatcher"));
    await byName(defs, "beads_memories").execute({ query: "q" }, ctxFor("dispatcher"));
    await byName(defs, "beads_memories").execute({}, ctxFor("dispatcher"));
    assert.deepEqual(calls.find((c) => c[0] === "search"), ["search", "ready", "--json"]);
    const memCalls = calls.filter((c) => c[0] === "memories");
    assert.deepEqual(memCalls[0], ["memories", "q", "--json"]);
    assert.deepEqual(memCalls[1], ["memories", "--json"]);
  });
  it("(k) empty ok output is the V1 never-blank error", async () => {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {
      beadsRuntime: {
        runner: { run: () => ({ ok: true, out: "" }) },
        cwd: "/work",
        locks: { tryAcquire: () => true, release: () => undefined },
      },
    });
    const out = await byName(defs, "beads_show").execute({ id: "bd-1" }, ctxFor("dispatcher"));
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["ok"], false);
    assert.match(String(payload["output"]), /returned empty output \(never blank\)/);
  });
});

describe("dispatch-b3h-fic FIX: adapter createBeadsCwdFor", () => {
  // The adapter module pulls deploy-only dispatch-dist imports, so it is
  // not importable in-repo; the exported resolver is evaluated verbatim
  // from the marker-delimited adapter source with node:path injected.
  function loadCwdFor(): (ctx: unknown) => (sessionID: string) => Promise<string | undefined> {
    const src = readFileSync(new URL("../../adapter/index.js", import.meta.url), "utf8");
    const begin = src.indexOf("// __BEADS_CWD_FOR_BEGIN__");
    const end = src.indexOf("// __BEADS_CWD_FOR_END__");
    assert.ok(begin !== -1 && end > begin, "adapter carries the delimited resolver");
    const body = src
      .slice(begin, end)
      .replace("export function createBeadsCwdFor", "function createBeadsCwdFor");
    const runner = new Function("path", `${body}; return createBeadsCwdFor;`) as (
      pathArg: unknown,
    ) => (ctx: unknown) => (sessionID: string) => Promise<string | undefined>;
    return runner(path);
  }
  it("resolves info.directory, info.path, and the location single-base; undefined on failure", async () => {
    const createBeadsCwdFor = loadCwdFor();
    const viaDirectory = createBeadsCwdFor({ session: { get: async () => ({ directory: "/sess/a" }) } });
    assert.equal(await viaDirectory("s1"), "/sess/a");
    const viaPath = createBeadsCwdFor({ session: { get: async () => ({ path: "/sess/b" }) } });
    assert.equal(await viaPath("s1"), "/sess/b");
    const viaLocation = createBeadsCwdFor({
      session: { get: async () => ({ location: { directory: "/base" }, subpath: "sub" }) },
    });
    assert.equal(await viaLocation("s1"), "/base/sub");
    const viaInfo = createBeadsCwdFor({
      session: { get: async () => ({ info: { location: { directory: "/i" }, subpath: "s" } }) },
    });
    assert.equal(await viaInfo("s1"), "/i/s");
    const throwing = createBeadsCwdFor({
      session: {
        get: async () => {
          throw new Error("gone");
        },
      },
    });
    assert.equal(await throwing("s1"), undefined);
    const missing = createBeadsCwdFor({ session: { get: async () => undefined } });
    assert.equal(await missing("s1"), undefined);
  });
  it("relative info.directory falls through to location/subpath, else undefined", async () => {
    const createBeadsCwdFor = loadCwdFor();
    const viaRelativeWithLocation = createBeadsCwdFor({
      session: { get: async () => ({ directory: "relative/dir", location: { directory: "/base" }, subpath: "sub" }) },
    });
    assert.equal(await viaRelativeWithLocation("s1"), "/base/sub");
    const viaRelativeAlone = createBeadsCwdFor({
      session: { get: async () => ({ directory: "relative/dir" }) },
    });
    assert.equal(await viaRelativeAlone("s1"), undefined);
  });
  it("adapter services binding threads cwdFor with the session lookup (binding-level guard)", async () => {
    // Binding-level guards, not a module-load test: the adapter pulls
    // deploy-only imports, so assert on the shipped source text.
    const src = readFileSync(new URL("../../adapter/index.js", import.meta.url), "utf8");
    assert.ok(src.includes("cwdFor: createBeadsCwdFor(ctx)"), "services binding threads cwdFor");
    assert.ok(src.includes("ctx.session.get({ sessionID })"), "resolver calls the session lookup");
  });
});
