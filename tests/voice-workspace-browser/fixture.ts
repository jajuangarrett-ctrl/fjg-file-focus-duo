import { Platform, TFile } from 'obsidian';
import FileFocusPlugin from '../../src/main';
import { VaultVoiceView } from '../../src/live/desktop-view';
import { VaultSearchResultsContent } from '../../src/live/search-results';
import { resultFolderBrowser } from '../../src/live/result-folder';
import { VAULT_VOICE_VIEW_TYPE } from '../../src/live/desktop-workspace';

const w = window as any;
w.notices = []; w.modals = [];
const stage = document.getElementById('workspace')!;
type Group = { node: HTMLElement; leaves: Leaf[]; shown?: Leaf };
const group = (): Group => ({ node: document.createElement('section'), leaves: [] });
const right = group(), sidebar = group();
stage.append(sidebar.node, right.node); sidebar.node.className = 'sidebar';
const app = {} as any;
const root = {}, side = {};
let active: Leaf, recent: Leaf;
let id = 0, inFlight = '', hold: string | undefined, release: (() => void) | undefined;
const files = new Map<string, TFile>();
const objectivePath = 'Objectives/Review - Objective.md';
const sameName = 'Notes/Review - Objective.md';
const notes = [objectivePath, sameName, 'Original.md', 'Pinned.md', 'A.md', 'B.md', 'Unsupported.bin'];
for (const path of notes) {
  const f = new TFile();
  f.name = path; f.path = path; f.extension = path.split('.').pop()!;
  files.set(path, f);
}
const browsed: string[] = [];
let folderNavigatorEnabled = true;
let openFromFolder: ((path: string) => void | Promise<void>) | undefined;
const requests: string[] = [], selectedPaths: string[] = [];
let ends = 0, disposes = 0, launches = 0;
class Leaf {
  id = ++id;
  body = document.createElement('article');
  view: any = {};
  type = 'empty';
  path = '';
  pinned = false;
  objectiveId = '';
  app = app;
  constructor(public parent: Group, public main: boolean) {
    parent.leaves.push(this);
    this.body.dataset.leaf = String(this.id);
    parent.node.append(this.body);
    this.render();
  }
  getRoot() { return this.main ? root : side; }
  getViewState() { return { type: this.type, state: { file: this.path, objectiveId: this.objectiveId }, pinned: this.pinned }; }
  async setViewState(state: any) {
    this.type = state.type;
    if (state.type === 'fjg-task-manager-objective-card') {
      this.path = ''; this.objectiveId = state.state.objectiveId;
      this.body.textContent = 'Objective card: Review';
    }
    if (this.type === VAULT_VOICE_VIEW_TYPE) {
      this.view = new VaultVoiceView(this as any, plugin, (closed: any) => {
        if ((plugin as any).desktopVoiceLeaf === closed) (plugin as any).desktopVoiceLeaf = null;
      });
      await this.view.onOpen();
      launches++;
    }
  }
  async openFile(file: TFile) {
    inFlight = file.path; requests.push(file.path);
    if (hold === file.path) {
      hold = undefined;
      await new Promise<void>(resolve => { release = resolve; });
    }
    inFlight = '';
    this.path = file.path; this.objectiveId = ''; this.type = 'markdown'; this.render();
  }
  detach() {
    this.view.onClose?.();
    this.parent.leaves = this.parent.leaves.filter(leaf => leaf !== this);
    this.body.remove();
    if (!this.parent.leaves.length) this.parent.node.remove();
    else if (this.parent.shown === this) show(this.parent.leaves[0]);
    if (active === this) active = recent = right.shown!;
  }
  render() { this.body.textContent = this.path ? 'Native note: ' + this.path : ''; }
}
function all() {
  return [...stage.querySelectorAll('section')].flatMap(node => (node as any).group?.leaves ?? []) as Leaf[];
}
function show(leaf: Leaf) {
  leaf.parent.shown = leaf;
  for (const item of leaf.parent.leaves) item.body.hidden = item !== leaf;
}
(right.node as any).group = right; (sidebar.node as any).group = sidebar;
const sidebarLeaf = new Leaf(sidebar, false); sidebarLeaf.type = 'fjg-file-focus-view';
sidebarLeaf.body.textContent = 'File Focus sidebar';
const origin = new Leaf(right, true); origin.type = 'markdown'; origin.path = 'Original.md'; origin.render();
const pinned = new Leaf(right, true); pinned.type = 'markdown'; pinned.path = 'Pinned.md'; pinned.pinned = true; pinned.render();
recent = origin; active = sidebarLeaf; show(origin); show(sidebarLeaf);
app.workspace = {
  rootSplit: root,
  get activeLeaf() { return active; },
  getMostRecentLeaf() { return recent; },
  iterateRootLeaves(handler: (leaf: Leaf) => void) { all().filter(leaf => leaf.main).forEach(handler); },
  iterateAllLeaves(handler: (leaf: Leaf) => void) { all().forEach(handler); },
  detachLeavesOfType(type: string) { all().filter(leaf => leaf.type === type).forEach(leaf => leaf.detach()); },
  createLeafBySplit(anchor: Leaf, direction: string, before: boolean) {
    if (!anchor.main || direction !== 'vertical') throw new Error('The split must be in the central workspace.');
    const lane = group();
    (lane.node as any).group = lane;
    if (before) anchor.parent.node.before(lane.node); else anchor.parent.node.after(lane.node);
    const leaf = new Leaf(lane, true); active = leaf; show(leaf); return leaf;
  },
  getLeaf() {
    if (active.type === 'empty') return active;
    const leaf = new Leaf(active.parent, active.main);
    return leaf;
  },
  setActiveLeaf(leaf: Leaf) { active = leaf; if (leaf.main) recent = leaf; },
  async revealLeaf(leaf: Leaf) { show(leaf); },
};
let objectiveManagerEnabled = true;
app.plugins = { getPlugin: (id: string) => id === 'fjg-task-manager' && objectiveManagerEnabled ? {
  resolveVoiceObjective: (file: TFile) => file === files.get(objectivePath) ? 'objective-1' : undefined,
  showVoiceObjective: (leaf: Leaf, objectiveId: string) => leaf.setViewState({ type: 'fjg-task-manager-objective-card', state: { objectiveId } }),
} : id === 'fjg-note-navigator-toolbar' && folderNavigatorEnabled ? {
  openFolderNavigatorForFile: (exactPath: string, opener: (path: string) => void | Promise<void>) => {
    if (!files.has(exactPath)) return false;
    browsed.push(exactPath);
    openFromFolder = opener;
    return true;
  },
} : undefined };
app.vault = { getAbstractFileByPath: (path: string) => files.get(path) };
app.viewRegistry = { getTypeByExtension: (ext: string) => ext === 'md' ? 'markdown' : undefined };
const plugin = new FileFocusPlugin(app, {} as any);
(plugin as any).settings = { liveApiKey: "", liveBackendModel: "fixture" };
const launch = () => plugin.openVaultVoice();
document.getElementById('sidebar-launch')!.addEventListener('click', () => { active = sidebarLeaf; launch(); });
document.getElementById('command-launch')!.addEventListener('click', launch);

let session: any;
w.voiceFixture = {
  disableNavigator: () => { folderNavigatorEnabled = false; },
  chooseFromFolder: (path: string) => openFromFolder?.(path),
  showAnswer(path: string) {
    const panel = (plugin as any).desktopVoiceLeaf.view.panel;
    panel.addAnswer({ status: 'supported', answer: 'Verified fixture', sources: [{path, offset: 0, quote: 'Synthetic citation text'}] });
    panel.addSource(path);
  },
  showMobileFolderButton() {
    Platform.isMobile = true;
    const host = document.createElement('div');
    host.id = 'mobile-results'; document.body.append(host);
    const title = 'Unsupported.bin';
    const result = { matches: [{ path: title, size: 4 }], next_offset: null, total_matches: 1, coverage: 'Fixture' };
    const request = { query: title, folder: '', mode: 'filenames', offset: 0 };
    new VaultSearchResultsContent(host, result, request,
      async (path) => { selectedPaths.push(path); }, async () => {}, () => {},
      resultFolderBrowser(app, async (path) => { requests.push(path); }));
  },
  disableObjectiveManager: () => { objectiveManagerEnabled = false; },
  showResults(cardFixture = false) {
    const view = (plugin as any).desktopVoiceLeaf.view as any;
    if (!session || view.panel.session !== session) {
      session = { selectedNote: (path: string) => selectedPaths.push(path), end: () => ends++, dispose: () => disposes++ };
      view.panel.session = session;
    }
    view.panel.showResults({
      matches: (cardFixture ? [objectivePath, sameName] : ['A.md', 'B.md', 'Unsupported.bin']).map(path => ({ path, excerpt: 'Synthetic result', size: 24 })),
      next_offset: null, total_matches: 3, coverage: 'Synthetic local search results.',
    }, { query: 'demo', folder: '', mode: 'filenames', offset: 0 }, session, {});
  },
  hold: (path: string) => { hold = path; },
  release: () => release?.(),
  unplug: () => (plugin as any).desktopVoiceLeaf.view.shutdown(), // production unload's exact chat shutdown
  state: () => ({
    launches, right: right.shown?.path, rightTabs: right.leaves.map(l => ({ id: l.id, path: l.path, pinned: l.pinned })),
    requests, selectedPaths, browsed, inFlight, ends, disposes, popups: w.modals.length, notices: w.notices,
  }),
};
