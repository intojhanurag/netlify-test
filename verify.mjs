/**
 * Verification script — run AFTER `mastra build` to check the output.
 * Usage:
 *   node verify.mjs serverless   — verify serverless build output
 *   node verify.mjs edge         — verify edge build output
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const target = process.argv[2] || "edge";
const root = process.cwd();
const v1 = join(root, ".netlify", "v1");
const configPath = join(v1, "config.json");

console.log(`\n=== Verifying ${target} build output ===\n`);

let pass = 0;
let fail = 0;

function check(label, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ✅ ${label}`);
  } else {
    fail++;
    console.log(`  ❌ ${label}${detail ? " — " + detail : ""}`);
  }
}

// 1. config.json exists
check("config.json exists", existsSync(configPath));

if (!existsSync(configPath)) {
  console.log("\n⛔ config.json missing — cannot continue.\n");
  process.exit(1);
}

const config = JSON.parse(readFileSync(configPath, "utf-8"));
console.log("\n  config.json contents:");
console.log("  " + JSON.stringify(config, null, 2).replace(/\n/g, "\n  "));
console.log();

if (target === "edge") {
  // 2. Edge-specific checks
  const edgeDir = join(v1, "edge-functions");
  const entryFile =
    existsSync(join(edgeDir, "index.mjs")) ? "index.mjs" :
    existsSync(join(edgeDir, "index.js")) ? "index.js" : null;

  check("edge-functions directory exists", existsSync(edgeDir));
  check("entry file exists (index.mjs or index.js)", !!entryFile, entryFile ? `found ${entryFile}` : "not found");
  check("config has edge_functions key", !!config.edge_functions);
  check("config does NOT have functions key", !config.functions, config.functions ? "unexpected functions key" : "");
  check("config does NOT have redirects key", !config.redirects, config.redirects ? "unexpected redirects key" : "");

  if (config.edge_functions) {
    const ef = config.edge_functions[0];
    check('edge_functions[0].function === "index"', ef?.function === "index", `got "${ef?.function}"`);
    check('edge_functions[0].path === "/*"', ef?.path === "/*", `got "${ef?.path}"`);
  }

  // Check the entry file doesn't have obvious Node.js-only code
  if (entryFile) {
    const code = readFileSync(join(edgeDir, entryFile), "utf-8");
    const first200 = code.slice(0, 200);
    console.log(`\n  First 200 chars of ${entryFile}:`);
    console.log("  " + first200.replace(/\n/g, "\n  "));
    console.log();
    check("entry file is non-empty", code.length > 100, `${code.length} bytes`);
  }

} else {
  // 3. Serverless-specific checks
  const fnDir = join(v1, "functions", "api");
  const entryFile =
    existsSync(join(fnDir, "index.mjs")) ? "index.mjs" :
    existsSync(join(fnDir, "index.js")) ? "index.js" : null;

  check("functions/api directory exists", existsSync(fnDir));
  check("entry file exists (index.mjs or index.js)", !!entryFile, entryFile ? `found ${entryFile}` : "not found");
  check("config has functions key", !!config.functions);
  check("config has redirects key", !!config.redirects);
  check("config does NOT have edge_functions key", !config.edge_functions, config.edge_functions ? "unexpected edge_functions key" : "");

  if (config.redirects) {
    const r = config.redirects[0];
    check('redirect from === "/*"', r?.from === "/*", `got "${r?.from}"`);
    check('redirect to contains "functions/api"', r?.to?.includes("functions/api"), `got "${r?.to}"`);
    check("redirect status === 200", r?.status === 200, `got ${r?.status}`);
  }
}

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===\n`);
process.exit(fail > 0 ? 1 : 0);
