function stripLeadingOrderPrefix(fileName) {
  return fileName.replace(/^\d+\.\s*/, "");
}

function normalizeFolderPath(folderPath) {
  return folderPath === "/" ? "" : folderPath;
}

function isDirectMarkdownChild(filePath, folderPath) {
  const normalizedFolderPath = normalizeFolderPath(folderPath);
  const prefix = normalizedFolderPath ? `${normalizedFolderPath}/` : "";
  if (!filePath.startsWith(prefix) || !filePath.toLowerCase().endsWith(".md")) {
    return false;
  }

  const rest = filePath.slice(prefix.length);
  return rest.length > 0 && !rest.includes("/");
}

function buildRenamePlan(files, folderPath, existingPaths = new Set()) {
  const normalizedFolderPath = normalizeFolderPath(folderPath);
  const prefix = normalizedFolderPath ? `${normalizedFolderPath}/` : "";
  const currentPaths = new Set(files.map((file) => file.path));
  const operations = files.map((file, index) => {
    const cleanName = stripLeadingOrderPrefix(file.name);
    return {
      from: file.path,
      to: `${prefix}${index + 1}.${cleanName}`,
    };
  });

  const targetCounts = new Map();
  for (const operation of operations) {
    targetCounts.set(operation.to, (targetCounts.get(operation.to) || 0) + 1);
  }

  const conflicts = operations
    .filter((operation) => {
      const duplicateTarget = targetCounts.get(operation.to) > 1;
      const existingConflict =
        existingPaths.has(operation.to) && !currentPaths.has(operation.to);
      return duplicateTarget || existingConflict;
    })
    .map((operation) => operation.to);

  return { operations, conflicts: Array.from(new Set(conflicts)) };
}

module.exports = {
  stripLeadingOrderPrefix,
  isDirectMarkdownChild,
  buildRenamePlan,
};
