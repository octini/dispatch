// Phase-3 battery: the writing-style layer (F14 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: style) +
// docs/features/writing-style.md F14-WS-01 … F14-WS-09. Pi-era src/ is
// untouched. No I/O, no rewriting: pins, lint, ladder, and records only.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BANNED_PHRASES,
  BANNED_POMPOUS_VERBS,
  EXPLANATION_WORD_CAP,
  INSTRUCTION_WORD_CAP,
  LIST_ITEM_CAP,
  NEVER_COMPRESS_KINDS,
  OVERLAY_WORD_BOUND,
  SEAT_OVERLAYS,
  STYLE_CORE,
  STYLE_CORE_BAND,
  STYLE_CORE_WORDS,
  VERBATIM_KINDS,
  applyStyleOverride,
  assertCoreNeverTrimmed,
  assertSandwich,
  assertStandingOwner,
  countWords,
  isBlocking,
  isCarvedOut,
  lintInScope,
  lintProse,
  preferenceDisclosure,
  promotionStage,
  reviewStyleGate,
  sandwichPrompt,
  seatOverlay,
} from "../v2/style.js";

describe("CORE F14-WS-01: 159-word verbatim pin inside the 150–250 band", () => {
  it("core counts exactly 159 whitespace tokens", () => {
    assert.equal(countWords(STYLE_CORE), 159);
    assert.equal(STYLE_CORE_WORDS, 159);
  });

  it("159 holds inside the band, which binds one copy", () => {
    assert.ok(STYLE_CORE_WORDS >= STYLE_CORE_BAND[0] && STYLE_CORE_WORDS <= STYLE_CORE_BAND[1]);
  });

  it("string pin: distinctive clauses ride verbatim", () => {
    assert.match(STYLE_CORE, /^1\. Lead with the result or action\./);
    assert.match(STYLE_CORE, /Never use pompous verbs: utilize, leverage, facilitate, commence, delve, or similar wording\./);
    assert.match(STYLE_CORE, /"not X, it's Y" contrast/);
    assert.match(STYLE_CORE, /Escape hatch \(Orwell rule 6\)/);
    assert.match(STYLE_CORE, /Validation, error handling, auth, secrets, and deletes stay complete\.$/);
  });
});

describe("SANDWICH F14-WS-01: top-in-authored, bottom-in-exposure, never trimmed", () => {
  it("sandwich carries the core verbatim at top and bottom", () => {
    const prompt = sandwichPrompt("body prose");
    assert.equal(prompt.top, STYLE_CORE);
    assert.equal(prompt.bottom, STYLE_CORE);
    assert.doesNotThrow(() => assertSandwich(prompt));
  });

  it("a missing copy fails the sandwich check", () => {
    assert.throws(() => assertSandwich({ top: "other", body: "", bottom: STYLE_CORE }), /TOP and BOTTOM/);
    assert.throws(() => assertSandwich({ top: STYLE_CORE, body: "", bottom: "other" }), /TOP and BOTTOM/);
  });

  it("the core is required content: no trim path removes it", () => {
    assert.doesNotThrow(() => assertCoreNeverTrimmed(["evidence"]));
    assert.throws(() => assertCoreNeverTrimmed([STYLE_CORE]), /never trimmed/);
  });
});

describe("OVERLAYS F14-WS-02: one thin overlay per seat", () => {
  it("each seat carries its overlay", () => {
    assert.match(seatOverlay("dispatcher"), /owner and a next action/);
    assert.match(seatOverlay("writer"), /file:line discipline/);
    assert.match(seatOverlay("seeker"), /never present an unverified source as verified/);
    assert.match(seatOverlay("expert"), /cold-read every review/);
    assert.equal(Object.keys(SEAT_OVERLAYS).length, 4);
  });

  it("every overlay holds at most 30 words", () => {
    assert.equal(OVERLAY_WORD_BOUND, 30);
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      assert.ok(countWords(seatOverlay(seat)) <= OVERLAY_WORD_BOUND, `${seat} overlay over bound`);
    }
  });
});

describe("LINT F14-WS-03: mechanical only, detective-first, carved-out exempt", () => {
  it("pins the mechanical caps and the banned lists", () => {
    assert.equal(INSTRUCTION_WORD_CAP, 20);
    assert.equal(EXPLANATION_WORD_CAP, 25);
    assert.equal(LIST_ITEM_CAP, 5);
    assert.ok(BANNED_POMPOUS_VERBS.includes("utilize"));
    assert.ok(BANNED_POMPOUS_VERBS.includes("delve"));
    assert.ok(BANNED_PHRASES.includes("seamless"));
    assert.ok(BANNED_PHRASES.includes("robust"));
  });

  it("over-cap spans, em-dashes, banned phrases, and long lists report", () => {
    const long = lintProse([{ text: "word ".repeat(30).trim(), carvedOut: false }]);
    assert.ok(long.some((f) => f.rule === "length-cap"));
    const dash = lintProse([{ text: "clean clause — with dash", carvedOut: false }]);
    assert.ok(dash.some((f) => f.rule === "em-dash"));
    const banned = lintProse([{ text: "this is seamless work", carvedOut: false }]);
    assert.ok(banned.some((f) => f.rule === "banned-phrase"));
    const list = lintProse([{ text: "short", carvedOut: false }], 6);
    assert.ok(list.some((f) => f.rule === "list-cap"));
  });

  it("carved-out spans never trigger; conforming prose reports zero", () => {
    const exempt = lintProse([{ text: "this is seamless work — quoted", carvedOut: true }], 99);
    assert.ok(!exempt.some((f) => f.rule === "banned-phrase" || f.rule === "em-dash"));
    assert.deepEqual(lintProse([{ text: "Lead with the result.", carvedOut: false }], 3), []);
  });

  it("promotion needs pilot evidence plus sign-off; pre-promotion gates nothing", () => {
    assert.equal(promotionStage({ pilotEvidence: false, userSignoff: false }), "proposed");
    assert.equal(promotionStage({ pilotEvidence: true, userSignoff: false }), "piloted");
    assert.equal(promotionStage({ pilotEvidence: false, userSignoff: true }), "user-signed");
    assert.equal(promotionStage({ pilotEvidence: true, userSignoff: true }), "blocking");
    assert.equal(isBlocking("proposed"), false);
    assert.equal(isBlocking("blocking"), true);
  });

  it("mechanical lint is prose-scoped; machine formats stay out", () => {
    assert.equal(lintInScope("prose"), true);
    assert.equal(lintInScope("machine-format"), false);
  });
});

describe("CARVE-OUTS F14-WS-04/05: verbatim and never-compress spans", () => {
  it("verbatim and never-compress kinds carve out", () => {
    for (const kind of [...VERBATIM_KINDS, ...NEVER_COMPRESS_KINDS]) {
      assert.equal(isCarvedOut(kind), true);
    }
    assert.equal(isCarvedOut("chat-opinion"), false);
  });
});

describe("OVERRIDE F14-WS-06: disclosed per-output only; silent fails", () => {
  it("disclosed overrides apply with their note", () => {
    const applied = applyStyleOverride({ disclosed: true, note: "user asked for bullets" });
    assert.equal(applied.applied, true);
    assert.equal(applied.disclosure, "user asked for bullets");
  });

  it("undisclosed breaks fail the review-gate check", () => {
    assert.throws(() => applyStyleOverride({ disclosed: false, note: null }), /Undisclosed|undisclosed/);
  });
});

describe("GATE F14-WS-08/09: cold-read review plus standing-vs-one-off disclosure", () => {
  it("pre-promotion findings ride the report without blocking", () => {
    const gate = reviewStyleGate({
      findings: [{ rule: "banned-phrase", detail: "x" }],
      stage: "proposed",
    });
    assert.equal(gate.verdict, "pass-with-notes");
  });

  it("a fired promoted rule blocks until cleared", () => {
    const blocked = reviewStyleGate({
      findings: [{ rule: "banned-phrase", detail: "x" }],
      stage: "blocking",
    });
    assert.equal(blocked.verdict, "blocked");
    const clean = reviewStyleGate({ findings: [], stage: "blocking" });
    assert.equal(clean.verdict, "pass-with-notes");
  });

  it("standing discloses once at session start; one-offs carry in-output notes", () => {
    assert.equal(preferenceDisclosure("standing"), "session-start");
    assert.equal(preferenceDisclosure("one-off"), "in-output");
  });

  it("only the user creates or changes standing preferences", () => {
    assert.doesNotThrow(() => assertStandingOwner("user"));
    assert.throws(() => assertStandingOwner("seat"), /only the user/);
  });
});
