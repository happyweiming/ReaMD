import { createId } from "./ids.js";

const MARKDOWN_EXTENSION = /\.(md|markdown)$/i;

export class DocumentStore {
  constructor() {
    this.tabs = [];
    this.activeId = null;
  }

  get activeTab() {
    return this.tabs.find((tab) => tab.id === this.activeId) ?? null;
  }

  addDocument(fileName, source, options = {}) {
    const documentID = options.documentID ?? null;
    if (documentID) {
      const existing = this.tabs.find((tab) => tab.documentID === documentID);
      if (existing) {
        existing.fileName = fileName;
        existing.source = source;
        existing.baseURL = options.baseURL ?? null;
        existing.headings = [];
        existing.currentHeadingId = null;
        existing.diagramCache.key = "";
        existing.diagramCache.fragments.clear();
        this.activeId = existing.id;
        return existing;
      }
    }
    const tab = {
      id: createId(),
      documentID,
      fileName,
      source,
      baseURL: options.baseURL ?? null,
      sampleId: options.sampleId ?? null,
      scrollTop: 0,
      currentHeadingId: null,
      headings: [],
      search: { query: "", current: 0 },
      diagramCache: { key: "", fragments: new Map() },
      renderRevision: 0,
    };
    this.tabs.push(tab);
    if (options.activate !== false || !this.activeId) {
      this.activeId = tab.id;
    }
    return tab;
  }

  activate(id) {
    if (!this.tabs.some((tab) => tab.id === id)) {
      return null;
    }
    this.activeId = id;
    return this.activeTab;
  }

  close(id) {
    const index = this.tabs.findIndex((tab) => tab.id === id);
    if (index === -1) {
      return;
    }
    const wasActive = this.activeId === id;
    this.tabs.splice(index, 1);
    if (this.tabs.length === 0) {
      this.activeId = null;
    } else if (wasActive) {
      const adjacentTab = this.tabs[index] ?? this.tabs[index - 1];
      this.activeId = adjacentTab.id;
    }
  }
}

export async function readMarkdownFile(file) {
  if (!MARKDOWN_EXTENSION.test(file.name)) {
    throw new Error(`${file.name}：仅支持 .md 和 .markdown 文件`);
  }

  let source;
  try {
    const buffer = await file.arrayBuffer();
    source = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new Error(`${file.name}：无法按 UTF-8 解码`);
  }

  return {
    fileName: file.name,
    source: source.replace(/^\uFEFF/, ""),
  };
}
