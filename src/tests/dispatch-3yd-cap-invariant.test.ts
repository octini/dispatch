// dispatch-3yd: single invariant binding the prompt-core cap count to the
// exposure ledger. The 500/1000 pair lives ONCE in src/v2/skills.ts
// (F8-PS-02 home); src/prompt.ts derives its assembly copy from it, so
// mutating one site without the other is impossible — and this suite pins
// the values, the cross-module tie, and the ledger ordering that keeps
// core-fitting prompts off the exposure park path.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_EXPOSURE_BOUND,
  EXPOSURE_WARN_FRACTION,
  PROMPT_CORE_HARD_CAP,
  PROMPT_CORE_TARGET,
} from "../prompt.js";
import {
  PROMPT_HARD_CAP_TOKENS,
  PROMPT_TARGET_TOKENS,
  assertPromptCoreBudget,
  checkPromptCoreBudget,
  trimToCap,
} from "../v2/skills.js";

describe("dispatch-3yd INVARIANT: one prompt-core cap, assembly derives from skills", () => {
  it("both sites name the same 500/1000 pair — drift fails the suite", () => {
    assert.equal(PROMPT_TARGET_TOKENS, 500);
    assert.equal(PROMPT_HARD_CAP_TOKENS, 1000);
    assert.equal(PROMPT_CORE_TARGET, PROMPT_TARGET_TOKENS);
    assert.equal(PROMPT_CORE_HARD_CAP, PROMPT_HARD_CAP_TOKENS);
  });

  it("the exposure ledger bound clears the core cap with a live warn band", () => {
    assert.ok(
      DEFAULT_EXPOSURE_BOUND > PROMPT_CORE_HARD_CAP,
      `exposure bound ${DEFAULT_EXPOSURE_BOUND} must clear the core cap ${PROMPT_CORE_HARD_CAP}: core-fitting prompts never park on exposure`,
    );
    assert.ok(EXPOSURE_WARN_FRACTION > 0 && EXPOSURE_WARN_FRACTION < 1);
    assert.equal(DEFAULT_EXPOSURE_BOUND * EXPOSURE_WARN_FRACTION, 1500);
  });

  it("skills-side counting refuses exactly where the assembly refuses", () => {
    assert.notEqual(checkPromptCoreBudget(PROMPT_CORE_HARD_CAP).status, "refused");
    assert.equal(checkPromptCoreBudget(PROMPT_CORE_HARD_CAP + 1).status, "refused");
    assert.throws(() => assertPromptCoreBudget(PROMPT_HARD_CAP_TOKENS + 1), /never assemble/);
    const fitting = trimToCap(PROMPT_HARD_CAP_TOKENS - 10, [
      { id: "body", kind: "non-required-body", tokens: 10 },
    ]);
    assert.equal(fitting.trimmed.length, 0, "a set fitting the shared cap survives the skills trim");
    assert.equal(fitting.kept.length, 1);
  });
});
