const test = require("node:test");
const assert = require("node:assert/strict");
const {
  stripLeadingOrderPrefix,
  isDirectMarkdownChild,
  buildRenamePlan,
} = require("./rename-logic");

test("stripLeadingOrderPrefix removes number-dot prefixes", () => {
  assert.equal(stripLeadingOrderPrefix("2.标题.md"), "标题.md");
  assert.equal(stripLeadingOrderPrefix("12. 标题.md"), "标题.md");
  assert.equal(stripLeadingOrderPrefix("标题.md"), "标题.md");
});

test("isDirectMarkdownChild accepts only direct markdown children", () => {
  assert.equal(isDirectMarkdownChild("Folder/A.md", "Folder"), true);
  assert.equal(isDirectMarkdownChild("Folder/Sub/A.md", "Folder"), false);
  assert.equal(isDirectMarkdownChild("Folder/A.txt", "Folder"), false);
  assert.equal(isDirectMarkdownChild("A.md", "/"), true);
});

test("buildRenamePlan numbers files according to supplied order", () => {
  const files = [
    { path: "Folder/2.B.md", name: "2.B.md" },
    { path: "Folder/1.A.md", name: "1.A.md" },
  ];

  const result = buildRenamePlan(files, "Folder");

  assert.deepEqual(result.operations, [
    { from: "Folder/2.B.md", to: "Folder/1.B.md" },
    { from: "Folder/1.A.md", to: "Folder/2.A.md" },
  ]);
  assert.deepEqual(result.conflicts, []);
});

test("buildRenamePlan reports conflicts before renaming", () => {
  const files = [{ path: "Folder/Title.md", name: "Title.md" }];
  const existingPaths = new Set(["Folder/1.Title.md"]);

  const result = buildRenamePlan(files, "Folder", existingPaths);

  assert.deepEqual(result.operations, [
    { from: "Folder/Title.md", to: "Folder/1.Title.md" },
  ]);
  assert.deepEqual(result.conflicts, ["Folder/1.Title.md"]);
});

test("buildRenamePlan treats vault root as no folder prefix", () => {
  const files = [{ path: "Title.md", name: "Title.md" }];

  const result = buildRenamePlan(files, "/");

  assert.deepEqual(result.operations, [
    { from: "Title.md", to: "1.Title.md" },
  ]);
});
