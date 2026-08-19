const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("Obsidian entrypoint does not require local helper modules", () => {
  const mainPath = path.join(__dirname, "main.js");
  const source = fs.readFileSync(mainPath, "utf8");

  assert.equal(/require\(["']\.\//.test(source), false);
});
