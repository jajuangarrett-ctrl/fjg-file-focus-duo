import { ItemView, TFile, Platform, type WorkspaceLeaf, type App } from 'obsidian';
import type FileTreeAlternativePlugin from '../main';
import { VaultVoicePanel } from './desktop-view';
import { DesktopVoiceNotePane, desktopVoiceAnchor, hasDesktopVoiceFileView, UnsupportedVoiceNote, VAULT_VOICE_VIEW_TYPE } from './desktop-workspace';
import { openHostedVoiceResult, type VoiceSelection } from './result-destination';
import { objectiveCardFor } from './objective-card';
import { canRead } from './vault-tools';

export const VAULT_VOICE_SIDEBAR_TYPE = 'fjg-file-focus-duo-vault-voice-sidebar';
const DASHBOARD_TYPE = 'fjg-vault-control-center';
type DashboardBridge = {
  context(leaf: WorkspaceLeaf): {file: TFile | null; folder: {path: string}} | null;
  preview(leaf: WorkspaceLeaf, file: TFile): Promise<boolean>;
  previewFromNavigator?(leaf: WorkspaceLeaf, file: TFile): Promise<boolean>;
};
function dashboardBridge(app: App): DashboardBridge | undefined {
  const host = app as App & {plugins?: {getPlugin?: (id: string) => {companionBridge?: DashboardBridge} | undefined}};
  return host.plugins?.getPlugin?.('vault-control-center')?.companionBridge;
}
export function sidebarVoiceContext(app: App): {anchor: WorkspaceLeaf | null; selection: VoiceSelection} {
  const workspace = app.workspace;
  // Mobile's active leaf can be a stale, hidden tab after routing into VCC.
  // Its most-recent root leaf is the visible document lane; never mistake a drawer for it.
  const recent = Platform.isMobile ? workspace.getMostRecentLeaf(workspace.rootSplit) : null;
  const anchor = recent && recent.getRoot() === workspace.rootSplit && recent.getViewState().type !== VAULT_VOICE_VIEW_TYPE
    ? recent : desktopVoiceAnchor(workspace);
  if (anchor?.getViewState().type === DASHBOARD_TYPE) {
    const current = dashboardBridge(app)?.context(anchor);
    return {anchor, selection: {folder: current?.folder.path === '/' ? '' : current?.folder.path || '', note: current?.file?.path || ''}};
  }
  const path = anchor?.getViewState().state?.file;
  const file = typeof path === 'string' ? app.vault.getAbstractFileByPath(path) : null;
  const readable = file instanceof TFile && canRead(file.path);
  const folder = readable ? file.parent?.path || '' : '';
  return {anchor, selection: {folder: folder === '/' ? '' : folder, note: readable ? file.path : ''}};
}

/** A separate native right drawer tab. Its chat never shares the root split's
 * state or recreates itself when the drawer closes and reopens. */
export class VaultVoiceSidebarView extends ItemView {
  private panel?: VaultVoicePanel;
  private notePane?: DesktopVoiceNotePane;
  private noteAnchor?: WorkspaceLeaf;
  constructor(leaf: WorkspaceLeaf, private plugin: FileTreeAlternativePlugin) { super(leaf); }
  getViewType(): string { return VAULT_VOICE_SIDEBAR_TYPE; }
  getDisplayText(): string { return 'Talk to Vault'; }
  getIcon(): string { return 'message-circle'; }
  async onOpen(): Promise<void> {
    if (this.panel) return;
    this.contentEl.empty();
    this.contentEl.addClass('fjg-vault-live-pane', 'fjg-vault-voice-sidebar');
    const selection = sidebarVoiceContext(this.app).selection;
    this.panel = new VaultVoicePanel(this.app, this.plugin, selection, async file => {
      const {anchor} = sidebarVoiceContext(this.app);
      if (!anchor) throw new UnsupportedVoiceNote();
      if (anchor.getViewState().type === DASHBOARD_TYPE) {
        const bridge = dashboardBridge(this.app);
        if (!bridge) throw new UnsupportedVoiceNote();
        return openHostedVoiceResult(path => {
          const current = this.app.vault.getAbstractFileByPath(path);
          if (!(current instanceof TFile) || current !== file) return Promise.resolve(false);
          // VCC 0.3.76+ already provides the folder-aware result route. Older
          // dashboards still receive the original in-place preview, never a new tab.
          return bridge.previewFromNavigator
            ? bridge.previewFromNavigator(anchor, current)
            : bridge.preview(anchor, current);
        }, file.path);
      }
      if (!hasDesktopVoiceFileView(this.app, file)) throw new UnsupportedVoiceNote();
      if (!this.notePane || this.noteAnchor !== anchor) {
        this.notePane?.close(); this.noteAnchor = anchor;
        this.notePane = new DesktopVoiceNotePane(this.app.workspace, this.leaf, anchor);
      }
      return this.notePane.open(file, path => this.app.vault.getAbstractFileByPath(path) === file, () => objectiveCardFor(this.app, file));
    }, undefined, {currentContext: () => sidebarVoiceContext(this.app).selection});
    this.panel.mount(this.contentEl);
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.panel?.refreshContextLabel()));
    this.registerEvent(this.app.workspace.on('file-open', () => this.panel?.refreshContextLabel()));
    this.registerEvent(this.app.workspace.on('layout-change', () => this.panel?.refreshContextLabel()));
    this.registerEvent(this.app.workspace.on('fjg-vcc:companion-context-v1' as 'layout-change', () => this.panel?.refreshContextLabel()));
  }
  refreshContext(): void { this.panel?.refreshContextLabel(); }
  async onClose(): Promise<void> { this.shutdown(); }
  shutdown(): void {
    this.panel?.close(true); this.panel = undefined;
    this.notePane?.close(); this.notePane = undefined; this.noteAnchor = undefined;
    this.contentEl.empty(); this.contentEl.removeClass('fjg-vault-live-pane', 'fjg-vault-voice-sidebar');
  }
}
