// Phase-2 battery extension: server/CLI package descriptor cases.
//
// Authority: PLAN section 8, Phase 2 (host foundation: Server/CLI package)
// + PLAN section 4 (stable-ID server plugin + CLI UI entry in the same
// package; host-neutral modules behind explicit adapters).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DISPATCH_PLUGIN_ID,
  REQUIRED_HOST_CAPABILITIES,
  describeDispatchPackage,
  validatePackageDescriptor,
} from "../v2/server-package.js";

describe("Phase-2 SERVER/CLI PACKAGE: stable-ID descriptor", () => {
  it("stable plugin ID is 'dispatch'", () => {
    assert.equal(DISPATCH_PLUGIN_ID, "dispatch");
  });

  it("descriptor carries the server entry and validates clean — no dead CLI entry", () => {
    const d = describeDispatchPackage();
    assert.equal(d.pluginId, DISPATCH_PLUGIN_ID);
    assert.ok(d.server.entry.length > 0);
    // dispatch-vis: no CLI consumer ships, so none is declared.
    assert.equal("cli" in d, false);
    assert.deepEqual(validatePackageDescriptor(d), []);
  });

  it("adapter boundary declares every required host capability", () => {
    const d = describeDispatchPackage();
    for (const cap of REQUIRED_HOST_CAPABILITIES) {
      assert.ok(d.hostCapabilities.includes(cap), `missing ${cap}`);
    }
  });

  it("agent provisioning defaults to config-files (no verified creation API)", () => {
    const d = describeDispatchPackage();
    assert.equal(d.server.agentProvisioning, "config-files");
  });

  it("validation rejects an unstable plugin ID", () => {
    const d = { ...describeDispatchPackage(), pluginId: "dispatch-v2" };
    assert.ok(validatePackageDescriptor(d).includes("PKG-ID-UNSTABLE"));
  });

  it("validation rejects a missing server entry", () => {
    const d = {
      ...describeDispatchPackage(),
      server: { entry: "", agentProvisioning: "config-files" as const },
    };
    assert.ok(validatePackageDescriptor(d).includes("PKG-NO-SERVER-ENTRY"));
  });

  it("validation rejects a dropped host capability", () => {
    const d = { ...describeDispatchPackage(), hostCapabilities: [] };
    const errors = validatePackageDescriptor(d);
    assert.ok(errors.some((e) => e.startsWith("PKG-MISSING-CAPABILITY:")));
    assert.equal(errors.length, REQUIRED_HOST_CAPABILITIES.length);
  });
});
