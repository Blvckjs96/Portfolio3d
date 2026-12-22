import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("build without the Turnstile site key fails and leaves no bundle", () => {
  for (const key of ["", "  "]) {
    const out = mkdtempSync(join(tmpdir(), "build-gate-"));
    writeFileSync(join(out, "old.js"), "");
    const run = spawnSync("node_modules/.bin/vite", ["build", "--outDir", out], {
      env: { ...process.env, VITE_TURNSTILE_SITE_KEY: key },
      encoding: "utf8",
    });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /VITE_TURNSTILE_SITE_KEY is missing or empty/);
    assert.equal(existsSync(out), false);
  }
});
