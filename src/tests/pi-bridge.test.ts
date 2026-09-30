// Pi bridge unit tests (tgo-88fa): seat detection, trigger gating, and the
// real-filesystem F9 effects against temp dirs (fake shell runner only;
// no network, no global installs).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isPrimarySession, seatForSession } from "../pi-seat.js";
import {
  ADVICE_BEGIN,
  ADVICE_END,
  PLUGIN_BEGIN,
  PLUGIN_END,
  classifyBlock,
  maybeBootstrap,
  settingsEntryPresent,
  type BootstrapRunner,
} from "../pi-bootstrap.js";

function fakeCtx(sessionFile: string | undefined): ExtensionContext {
  return {
    mode: "tui",
    cwd: "/tmp",
    hasUI: false,
    sessionManager: { getSessionFile: () => sessionFile },
  } as unknown as ExtensionContext;
}

const fakeRunner: BootstrapRunner = {
  gitRepoPresent: () => false,
  nestedInsideRepo: () => false,
  gitInit: () => true,
  bdVersion: () => "1.1.2",
  doltVersion: () => "2.1.0",
  bdInit: () => true,
};

function request(cwd: string, prompt = "check the setup"): Parameters<typeof maybeBootstrap>[0] {
  return {
    cwd,
    prompt,
    isPrimarySession: true,
    runner: fakeRunner,
    packageRef: "test-dispatch-pkg",
    today: "2026-09-30",
    version: "0.0.0-test",
    disclose: () => {},
    ask: () => true,
  };
}

describe("seat detection", () => {
  it("session with a file is the dispatcher seat", () => {
    const ctx = fakeCtx("/home/u/.pi/agent/sessions/x.jsonl");
    assert.equal(isPrimarySession(ctx), true);
    assert.equal(seatForSession(ctx), "dispatcher");
  });

  it("ephemeral session without a file is not primary (writer audit seat)", () => {
    const ctx = fakeCtx(undefined);
    assert.equal(isPrimarySession(ctx), false);
    assert.equal(seatForSession(ctx), "writer");
  });

  it("uncertainty fails closed to non-primary", () => {
    assert.equal(isPrimarySession(undefined), false);
    assert.equal(seatForSession(undefined), "writer");
    const throwing = { sessionManager: { getSessionFile: () => { throw new Error("boom"); } } } as unknown as ExtensionContext;
    assert.equal(isPrimarySession(throwing), false);
  });
});

describe("bootstrap trigger gating", () => {
  it("slash input bails (null)", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.equal(maybeBootstrap({ ...request(cwd), prompt: "/status" }), null);
  });

  it("subagent session bails (null)", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.equal(maybeBootstrap({ ...request(cwd), isPrimarySession: false }), null);
  });
});

describe("bootstrap real effects in a temp project", () => {
  it("first prose creates settings entry, beads advice + plugin blocks, gitignore, state", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    const report = maybeBootstrap(request(cwd));
    assert.ok(report !== null);
    assert.equal(report.enabled, true);

    const settings = JSON.parse(readFileSync(join(cwd, ".pi", "settings.json"), "utf-8")) as { packages: string[] };
    assert.ok(settings.packages.includes("test-dispatch-pkg"));

    const agents = readFileSync(join(cwd, "AGENTS.md"), "utf-8");
    assert.ok(agents.includes(PLUGIN_BEGIN) && agents.includes(PLUGIN_END));
    assert.ok(agents.includes(ADVICE_BEGIN) && agents.includes(ADVICE_END));

    const gitignore = readFileSync(join(cwd, ".gitignore"), "utf-8");
    assert.ok(gitignore.includes(".pi/dispatch-bootstrap.json"));

    assert.ok(existsSync(join(cwd, ".pi", "dispatch-bootstrap.json")));
  });

  it("second run is idempotent: present surfaces skip, no duplicate blocks", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.ok(maybeBootstrap(request(cwd)) !== null);
    const report = maybeBootstrap(request(cwd));
    assert.ok(report !== null);
    assert.ok(report.steps.every((s) => s.status === "skipped-setup" || s.status === "ran"));
    const agents = readFileSync(join(cwd, "AGENTS.md"), "utf-8");
    assert.equal(agents.split(PLUGIN_BEGIN).length - 1, 1);
    assert.equal(agents.split(ADVICE_BEGIN).length - 1, 1);
  });
});

describe("block classification", () => {
  it("half markers read as corrupt, never present", () => {
    const r = classifyBlock(`${PLUGIN_BEGIN}\ncontent\n`, PLUGIN_BEGIN, PLUGIN_END, "x");
    assert.equal(r.corrupt, true);
  });

  it("unparseable settings read as entry absent", () => {
    assert.equal(settingsEntryPresent("{not json", "pkg"), false);
    assert.equal(settingsEntryPresent(JSON.stringify({ packages: ["test-dispatch-pkg"] }), "test-dispatch-pkg"), true);
  });
});
