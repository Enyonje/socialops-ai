import test from "node:test";
import assert from "node:assert/strict";
import { lint } from "../src/studio-lint.js";

test("lint blocks banned claims and flags invented numbers", () => {
  const out = lint("X", ["Guaranteed returns of 90%"], { banned: ["guaranteed returns"], emojiLimit: 0 }, "no figures here");
  assert.equal(out[0].level, "block");
  assert.ok(out.some((i) => i.message.includes("90%")));
});
