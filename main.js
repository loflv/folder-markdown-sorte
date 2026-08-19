const { Modal, Notice, Plugin, TFile, TFolder } = require("obsidian");

const STYLE_ID = "folder-markdown-sorter-styles";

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

class FolderMarkdownSorterPlugin extends Plugin {
  async onload() {
    this.injectStyles();

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (!(file instanceof TFolder)) {
          return;
        }

        menu.addItem((item) => {
          item
            .setTitle("排序并编号 Markdown 文件")
            .setIcon("list-ordered")
            .onClick(() => this.openSortModal(file));
        });
      })
    );
  }

  onunload() {
    document.getElementById(STYLE_ID)?.remove();
  }

  openSortModal(folder) {
    const files = this.getDirectMarkdownFiles(folder);
    if (files.length === 0) {
      new Notice("这个文件夹没有第一层 Markdown 文件");
      return;
    }

    new MarkdownSortModal(this.app, folder, files, (orderedFiles) =>
      this.renameOrderedFiles(folder, orderedFiles)
    ).open();
  }

  getDirectMarkdownFiles(folder) {
    return folder.children
      .filter(
        (child) =>
          child instanceof TFile && isDirectMarkdownChild(child.path, folder.path)
      )
      .sort((a, b) =>
        stripLeadingOrderPrefix(a.name).localeCompare(
          stripLeadingOrderPrefix(b.name),
          undefined,
          { numeric: true, sensitivity: "base" }
        )
      );
  }

  async renameOrderedFiles(folder, orderedFiles) {
    const existingPaths = new Set(this.app.vault.getFiles().map((file) => file.path));
    const plan = buildRenamePlan(orderedFiles, folder.path, existingPaths);

    if (plan.conflicts.length > 0) {
      new Notice(`存在重名目标，已取消：${plan.conflicts[0]}`);
      return;
    }

    const operations = plan.operations.filter(
      (operation) => operation.from !== operation.to
    );
    if (operations.length === 0) {
      new Notice("文件名已经符合当前排序");
      return;
    }

    try {
      await this.applyRenameOperations(operations);
      new Notice(`已重命名 ${operations.length} 个 Markdown 文件`);
    } catch (error) {
      new Notice(`重命名失败：${error.message}`);
    }
  }

  async applyRenameOperations(operations) {
    const tempOperations = [];
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    for (const operation of operations) {
      const file = this.app.vault.getAbstractFileByPath(operation.from);
      if (!(file instanceof TFile)) {
        throw new Error(`找不到文件：${operation.from}`);
      }

      const tempPath = this.buildTempPath(operation.from, stamp, tempOperations.length);
      await this.app.fileManager.renameFile(file, tempPath);
      tempOperations.push({ tempPath, finalPath: operation.to });
    }

    for (const operation of tempOperations) {
      const file = this.app.vault.getAbstractFileByPath(operation.tempPath);
      if (!(file instanceof TFile)) {
        throw new Error(`找不到临时文件：${operation.tempPath}`);
      }

      await this.app.fileManager.renameFile(file, operation.finalPath);
    }
  }

  buildTempPath(sourcePath, stamp, index) {
    const slashIndex = sourcePath.lastIndexOf("/");
    const folderPrefix = slashIndex >= 0 ? `${sourcePath.slice(0, slashIndex)}/` : "";
    return `${folderPrefix}.__folder-sorter-${stamp}-${index}.md`;
  }

  injectStyles() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
.folder-markdown-sorter-modal .modal-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.folder-markdown-sorter-list {
  border: 1px solid var(--background-modifier-border);
  border-radius: 6px;
  max-height: 55vh;
  overflow: auto;
}

.folder-markdown-sorter-row {
  align-items: center;
  background: var(--background-primary);
  border-bottom: 1px solid var(--background-modifier-border);
  cursor: grab;
  display: grid;
  gap: 8px;
  grid-template-columns: 28px 1fr;
  min-height: 38px;
  padding: 6px 8px;
}

.folder-markdown-sorter-row:last-child {
  border-bottom: 0;
}

.folder-markdown-sorter-row.is-dragging {
  opacity: 0.45;
}

.folder-markdown-sorter-index {
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.folder-markdown-sorter-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-markdown-sorter-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
`;
    document.head.appendChild(style);
    this.registerDomEvent(window, "unload", () => style.remove());
  }
}

class MarkdownSortModal extends Modal {
  constructor(app, folder, files, onSubmit) {
    super(app);
    this.folder = folder;
    this.files = [...files];
    this.onSubmit = onSubmit;
    this.draggedIndex = null;
  }

  onOpen() {
    this.modalEl.addClass("folder-markdown-sorter-modal");
    this.render();
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl("h2", { text: "排序并编号 Markdown 文件" });
    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: this.folder.path || "仓库根目录",
    });

    const listEl = contentEl.createDiv({ cls: "folder-markdown-sorter-list" });
    this.files.forEach((file, index) => {
      const rowEl = listEl.createDiv({
        cls: "folder-markdown-sorter-row",
        attr: { draggable: "true" },
      });
      rowEl.createSpan({
        cls: "folder-markdown-sorter-index",
        text: `${index + 1}.`,
      });
      rowEl.createSpan({
        cls: "folder-markdown-sorter-name",
        text: stripLeadingOrderPrefix(file.name),
      });

      rowEl.addEventListener("dragstart", (event) => {
        this.draggedIndex = index;
        rowEl.addClass("is-dragging");
        event.dataTransfer.effectAllowed = "move";
      });

      rowEl.addEventListener("dragend", () => {
        this.draggedIndex = null;
        rowEl.removeClass("is-dragging");
      });

      rowEl.addEventListener("dragover", (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      });

      rowEl.addEventListener("drop", (event) => {
        event.preventDefault();
        this.moveDraggedFile(index);
      });
    });

    const actionsEl = contentEl.createDiv({ cls: "folder-markdown-sorter-actions" });
    actionsEl
      .createEl("button", { text: "取消" })
      .addEventListener("click", () => this.close());
    const confirmButton = actionsEl.createEl("button", {
      cls: "mod-cta",
      text: "确认重命名",
    });
    confirmButton.addEventListener("click", async () => {
      const orderedFiles = [...this.files];
      this.close();
      await this.onSubmit(orderedFiles);
    });
  }

  moveDraggedFile(targetIndex) {
    if (this.draggedIndex === null || this.draggedIndex === targetIndex) {
      return;
    }

    const [file] = this.files.splice(this.draggedIndex, 1);
    this.files.splice(targetIndex, 0, file);
    this.draggedIndex = targetIndex;
    this.render();
  }
}

module.exports = FolderMarkdownSorterPlugin;
