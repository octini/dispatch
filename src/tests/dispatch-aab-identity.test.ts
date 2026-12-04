// dispatch-aab: fingerprint-primary identity posture + symlink-spoof-closed
// install-path binding (F11-DM-02 table advisory, F11-DM-07 fingerprint
// primary). The pattern table is detection, not authority: a rename/variant
// the table misses is still decided by the installation fingerprint gate.
// The install path compares AFTER symlink resolution, and the bound path is
// canonicalized at bind time so a later symlink retarget reads as foreign.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  LOOKALIKE_IDENTITY_PATTERNS,
  MEMPALACE_IDENTITY_PIN,
  admitVaultBackend,
  assertSameInstallation,
  machineVault,
  openMachineVault,
} from "../memory/vault.js";

// Rename/variant the advisory table misses: dot-separator is in neither
// pattern (`mempalace` literal, `mem[-_ whitespace]?palace` close-separator).
const TABLE_MISS_VARIANT = "mem.palace";

describe("dispatch-aab fingerprint-primary: table miss never clears, fingerprint decides", () => {
  it("the advisory table misses the dot-variant (premise: evasion exists)", () => {
    assert.equal(
      LOOKALIKE_IDENTITY_PATTERNS.some((pattern) => pattern.test(TABLE_MISS_VARIANT)),
      false,
    );
  });

  it("variant + foreign fingerprint refused at the fingerprint gate (same path, so only the fingerprint decides)", () => {
    assert.throws(
      () =>
        openMachineVault({
          repo: "vault-repo",
          identity: { installPath: "/installs/owner", artifactFingerprint: "attacker-fp" },
          storedIdentity: { installPath: "/installs/owner", artifactFingerprint: "owner-fp" },
          exists: true,
          backend: TABLE_MISS_VARIANT,
        }),
      /foreign-installation vault refused \+ disclosed: artifact fingerprint mismatch/,
    );
  });

  it("variant + own identity admits (installation vouches; the name layer is advisory)", () => {
    const opened = openMachineVault({
      repo: "vault-repo",
      identity: { installPath: "/installs/owner", artifactFingerprint: "owner-fp" },
      storedIdentity: { installPath: "/installs/owner", artifactFingerprint: "owner-fp" },
      exists: true,
      backend: TABLE_MISS_VARIANT,
    });
    assert.equal(opened.vault.kind, "machine");
  });

  it("exact pin still admits at the name layer; recognized lookalikes still refused", () => {
    assert.deepEqual(admitVaultBackend(MEMPALACE_IDENTITY_PIN), { admitted: true });
    assert.throws(() => admitVaultBackend("mempalace-tech-sync"), /lookalike backend refused/);
  });

  it("fingerprint decides even when paths alias: same vault via symlink, wrong fingerprint refused", () => {
    const base = mkdtempSync(join(tmpdir(), "dispatch-aab-"));
    const real = join(base, "real");
    mkdirSync(real);
    const link = join(base, "link");
    symlinkSync(real, link);
    assert.throws(
      () =>
        assertSameInstallation(
          { installPath: link, artifactFingerprint: "attacker-fp" },
          { installPath: real, artifactFingerprint: "owner-fp" },
        ),
      /artifact fingerprint mismatch/,
    );
  });
});

describe("dispatch-aab symlink-closed install-path binding", () => {
  it("symlink alias tolerated: link resolving to the stored vault admits (no false lockout)", () => {
    const base = mkdtempSync(join(tmpdir(), "dispatch-aab-"));
    const real = join(base, "real");
    mkdirSync(real);
    const link = join(base, "link");
    symlinkSync(real, link);
    assertSameInstallation(
      { installPath: link, artifactFingerprint: "fp" },
      { installPath: real, artifactFingerprint: "fp" },
    );
  });

  it("symlink spoof denied: link pointing elsewhere refuses after resolution", () => {
    const base = mkdtempSync(join(tmpdir(), "dispatch-aab-"));
    const real = join(base, "real");
    const elsewhere = join(base, "elsewhere");
    mkdirSync(real);
    mkdirSync(elsewhere);
    const spoof = join(base, "spoof");
    symlinkSync(elsewhere, spoof);
    assert.throws(
      () =>
        assertSameInstallation(
          { installPath: spoof, artifactFingerprint: "fp" },
          { installPath: real, artifactFingerprint: "fp" },
        ),
      /install-path mismatch after symlink resolution/,
    );
  });

  it("bind-time canonicalization closes retarget: bound S->T1, later S->T2 reads foreign", () => {
    let target = "/vaults/good";
    const retargetable = (path: string): string => (path === "/bound/link" ? target : path);
    const bound = machineVault(
      "vault-repo",
      false,
      { installPath: "/bound/link", artifactFingerprint: "fp" },
      retargetable,
    );
    assert.equal(bound.vault.identity?.installPath, "/vaults/good");
    target = "/vaults/evil";
    assert.throws(
      () =>
        openMachineVault(
          {
            repo: "vault-repo",
            identity: { installPath: "/bound/link", artifactFingerprint: "fp" },
            storedIdentity: bound.vault.identity ?? null,
            exists: true,
          },
          retargetable,
        ),
      /install-path mismatch after symlink resolution/,
    );
  });
});
