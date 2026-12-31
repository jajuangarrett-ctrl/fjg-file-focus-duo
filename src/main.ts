import { migrateBackendProfiles } from "./live/backend-profile";
import { rememberMobileFolderDocument } from 'utils/mobileFolderOpen';
import { Plugin, App, EventRef, Modal, Setting, addIcon, TAbstractFile, TFile, TFolder, Notice, Platform, WorkspaceLeaf } from 'obsidian';
import { FileTreeView } from './FileTreeView';
import { ZoomInIcon, ZoomOutIcon, ZoomOutDoubleIcon, LocationIcon, SpaceIcon } from './utils/icons';
import { FileTreeAlternativePluginSettings, FileTreeAlternativePluginSettingsTab, DEFAULT_SETTINGS, validateFoldTuning } from './settings';
import { FileTreeViewMode, VaultChange, VaultChangeDetail, eventTypes } from 'utils/types';
import { getBookmarkTitle } from 'utils/Utils';
import { ensureNoteProperties, ensureNotePropertiesWithNotice, isMarkdownFile } from 'utils/noteProperties';
import { getPageText } from 'utils/noteContent';
import { DebouncedBatchQueue, getMobilePerformancePolicy } from './mobilePerformance';
import { VaultVoiceModal } from './live/modal';
import { VaultVoiceView } from './live/desktop-view';
import { VaultVoiceSidebarView, VAULT_VOICE_SIDEBAR_TYPE } from './live/sidebar-view';
import type { VoiceSelection } from './live/result-destination';
import { canRead } from './live/vault-tools';
import { desktopVoiceAnchor, VAULT_VOICE_VIEW_TYPE } from './live/desktop-workspace';
import { FoldLayoutController, type FoldPose } from './foldLayout';
import { openCurrentFileFolder } from './components/FileView/CurrentFileFolderModal';
import { BROWSE_CURRENT_FOLDER_COMMAND, BROWSE_CURRENT_FOLDER_NAME, installMobileFolderToolbar } from './utils/mobileFolderToolbar';

type AppWithCommands = App & { commands?: { removeCommand?: (id: string) => void } };
const FOLD_COMMAND_IDS = ['fold-trace-inspect', 'fold-trace-copy', 'fold-trace-save'] as const;
const FOLD_POSES: readonly FoldPose[] = ['unlabeled', 'folded', 'unfolded', 'drawer', 'keyboard', 'rotation', 'split', 'resume'];

const FileFocusIcon = `
    <g fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 29c0-7 5-12 12-12h17l10 10h29c7 0 12 5 12 12v17H12Z" />
        <path d="M29 56v12h42" />
        <path d="M46 68v10" />
        <path d="M71 68v10" />
        <rect x="35" y="78" width="22" height="15" rx="4" />
        <rect x="60" y="78" width="22" height="15" rx="4" />
    </g>
`;

const FileFocusTrashIcon = `
    <g fill="currentColor" stroke="none" transform="translate(6.25 0) scale(0.1953125)">
        <path d="M432 32H312l-9.4-18.7A24 24 0 0 0 281.1 0H166.8a23.72 23.72 0 0 0-21.4 13.3L136 32H16A16 16 0 0 0 0 48v32a16 16 0 0 0 16 16h416a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16zM53.2 467a48 48 0 0 0 47.9 45h245.8a48 48 0 0 0 47.9-45L416 128H32z" />
    </g>
`;

const INBOX_MORNING_BRIEF_PATH = 'Artifacts/Inbox Morning Brief/Inbox Morning Brief.html';
const DELETE_CURRENT_FILE_COMMAND_ID = 'app:delete-file';
const FILE_FOCUS_TRASH_ICON = 'fjg-file-focus-duo-trash';

export default class FileTreeAlternativePlugin extends Plugin {
    private foldController?: FoldLayoutController;
    private foldViews?: Map<FileTreeView, () => void>;
    private foldLayoutEvent?: EventRef;
    private foldTraceModal?: Modal;
    private unregisterFoldCommands?: () => void;
    private desktopVoiceLeaf: WorkspaceLeaf | null = null;
    private desktopVoiceOpening = false;
    private sidebarVoiceOpening?: Promise<WorkspaceLeaf | null>;
    private pendingDesktopVoice?: VoiceSelection;
    private voiceUnloading = false;
    private vaultVoiceModal: VaultVoiceModal | null = null;
    settings: FileTreeAlternativePluginSettings;
    lastActiveFile: TFile | null = null;
    ribbonIconEl: HTMLElement | undefined = undefined;
    inboxMorningBriefRibbonIconEl: HTMLElement | undefined = undefined;
    ribbonMutationObserver: MutationObserver | undefined = undefined;
    folderRevealListeners = new Map<FileTreeView, (folder: TFolder) => void>();
    mountedFileTreeViews = new Set<FileTreeView>();
    hydratingFileTreeLeaves = new WeakSet<WorkspaceLeaf>();
    mobileVaultChangeQueue = new DebouncedBatchQueue<VaultChangeDetail>(
        250,
        (change) => `${change.changeType}:${change.oldPath}:${change.file.path}`,
        (changes) => {
            window.dispatchEvent(new CustomEvent(eventTypes.vaultChanges, { detail: { changes } }));
        }
    );

    keys = {
        activeFolderPathKey: 'fjgFileFocusDuo-ActiveFolderPath',
        pinnedFilesKey: 'fjgFileFocusDuo-PinnedFiles',
        openFoldersKey: 'fjgFileFocusDuo-OpenFolders',
        customHeightKey: 'fjgFileFocusDuo-CustomHeight',
        customWidthKey: 'fjgFileFocusDuo-CustomWidth',
        focusedFolder: 'fjgFileFocusDuo-FocusedFolder',
    };

    // File Tree View Variables
    VIEW_TYPE = 'fjg-file-focus-duo-view';
    VIEW_DISPLAY_TEXT = 'FJG File Focus Duo';
    ICON = 'fjg-file-focus-duo';

    async onload() {
        console.log('Loading FJG File Focus Duo Plugin');

        addIcon(this.ICON, FileFocusIcon);
        addIcon(FILE_FOCUS_TRASH_ICON, FileFocusTrashIcon);
        addIcon('fjgduo-zoomInIcon', ZoomInIcon);
        addIcon('fjgduo-zoomOutIcon', ZoomOutIcon);
        addIcon('fjgduo-zoomOutDoubleIcon', ZoomOutDoubleIcon);
        addIcon('fjgduo-locationIcon', LocationIcon);
        addIcon('fjgduo-spaceIcon', SpaceIcon);

        // Load Settings
        this.addSettingTab(new FileTreeAlternativePluginSettingsTab(this.app, this));
        await this.loadSettings();
        if (this.settings.foldAwareLayout === true) this.syncFoldLayout();
        await this.importOriginalVisibilitySettings();
        this.lastActiveFile = this.app.workspace.getActiveFile();
        if (Platform.isMobile) rememberMobileFolderDocument(this.app.workspace, this.app.workspace.activeLeaf);
        this.registerView(VAULT_VOICE_VIEW_TYPE, leaf => new VaultVoiceView(leaf, this, closed => {
            if (this.desktopVoiceLeaf === closed) this.desktopVoiceLeaf = null;
        }));
        this.addCommand({ id: 'talk-to-vault', name: 'Talk to Your Vault', callback: () => this.openVaultVoice() });
        this.registerView(VAULT_VOICE_SIDEBAR_TYPE, leaf => new VaultVoiceSidebarView(leaf, this));
        this.addCommand({ id: 'talk-to-vault-right-sidebar', name: 'Talk to Vault (right sidebar)', callback: () => { void this.openVaultVoiceSidebar(); } });
        this.app.workspace.onLayoutReady(() => { if (!this.voiceUnloading) void this.openVaultVoiceSidebar(false); });
        this.addCommand({
            id: BROWSE_CURRENT_FOLDER_COMMAND,
            name: BROWSE_CURRENT_FOLDER_NAME,
            icon: 'folder-open',
            callback: () => openCurrentFileFolder(this),
        });
        if (Platform.isMobile) this.app.workspace.onLayoutReady(() => {
            // The drawer button remains available if the app doesn’t expose this optional setting.
            try { installMobileFolderToolbar(this.app.vault as unknown as Parameters<typeof installMobileFolderToolbar>[0], this.app.vault.getName(), this.manifest.id, window.localStorage); }
            catch { /* Keep startup independent of toolbar settings. */ }
        });

        // Register File Tree View
        this.registerView(this.VIEW_TYPE, (leaf) => {
            return new FileTreeView(leaf, this);
        });

        // Event Listeners
        this.app.workspace.onLayoutReady(async () => {
            if (await this.importOriginalVisibilitySettings()) this.refreshTreeLeafs();
            this.scheduleRestoredLeafHydration();
            const policy = this.getMobilePerformancePolicy();
            await this.hydrateRestoredFileTreeLeafs(policy.mountReactTree);
            await this.selectStartupSidebar(Platform.isMobile, policy.attachViewOnLayoutReady, policy.revealViewOnLayoutReady);
        });

        this.registerEvent(
            this.app.workspace.on('active-leaf-change', async (leaf) => {
                if (Platform.isMobile) rememberMobileFolderDocument(this.app.workspace, leaf);
                if (leaf?.getViewState().type !== this.VIEW_TYPE) return;
                await this.hydrateFileTreeLeaf(leaf, true);
                if (typeof (leaf.view as FileTreeView).activateWhenVisible === 'function') {
                    (leaf.view as FileTreeView).activateWhenVisible();
                }
            })
        );

        this.registerEvent(
            this.app.workspace.on('layout-change', () => {
                void this.hydrateRestoredFileTreeLeafs(this.getMobilePerformancePolicy().mountReactTree);
            })
        );

        // Add Command to Open File Tree Leaf
        this.addCommand({
            id: 'open-fjg-file-focus-duo-view',
            name: 'Open FJG File Focus Duo view',
            callback: async () => await this.openFileTreeLeaf(true),
        });

        this.addCommand({
            id: 'open-recent-notes-panel',
            name: 'Open Recent Notes in FJG File Focus Duo',
            callback: async () => await this.openFocusPanel('recent'),
        });

        this.addCommand({
            id: 'open-bookmarks-panel',
            name: 'Open Bookmarks in FJG File Focus Duo',
            callback: async () => await this.openFocusPanel('bookmarks'),
        });

        this.addCommand({
            id: 'open-inbox-morning-brief',
            name: 'Open Inbox Morning Brief',
            callback: async () => await this.openInboxMorningBrief(),
        });

        this.addCommand({
            id: 'refresh-note-properties',
            name: 'Refresh note properties',
            callback: async () => await ensureNotePropertiesWithNotice(this, this.app.workspace.getActiveFile()),
        });

        this.addCommand({
            id: 'delete-current-file',
            name: 'Delete current file',
            icon: FILE_FOCUS_TRASH_ICON,
            callback: () => void this.deleteCurrentFile(),
        });

        this.addCommand({
            id: 'copy-current-note-to-clipboard',
            name: 'Copy page text to clipboard',
            icon: 'copy',
            editorCallback: async (editor) => {
                try {
                    await navigator.clipboard.writeText(getPageText(editor.getValue()));
                    new Notice('Copied page text to clipboard.');
                } catch (error) {
                    console.error('FJG File Focus Duo could not copy the current note:', error);
                    new Notice('Could not copy the page text to the clipboard.');
                }
            },
        });

        this.app.workspace.onLayoutReady(() => {
            if (this.settings.bookmarksEvents) {
                this.bookmarksAddEventListener();
            }
        });

        this.registerEvent(this.app.workspace.on('file-open', this.onFileOpen));

        this.addCommand({id:'match-original-visibility',name:'Match original hidden file settings',callback: async () => {
            if (!(this.app as any).plugins?.plugins?.['fjg-file-focus']?.settings) { new Notice('The original File Focus plugin is not loaded on this device. Your Duo filters are unchanged.'); return; }
            await this.importOriginalVisibilitySettings(true);
            this.refreshTreeLeafs();
            new Notice('Matched the original visibility settings. Python source/cache files remain hidden.');
        }});
        this.addCommand({id:'open-duo-tab',name:'Open File Focus Duo as a tab',callback: async () => {
            const leaf = this.app.workspace.getLeaf('tab');
            await leaf.setViewState({type:this.VIEW_TYPE,active:true});
            this.app.workspace.revealLeaf(leaf);
        }});
        this.addCommand({id:'reset-duo-layout',name:'Reset Duo layout',callback: () => {
            localStorage.removeItem('fjgFileFocusDuo-column-ratio');
            localStorage.removeItem(this.keys.customHeightKey); localStorage.removeItem(this.keys.customWidthKey);
            new Notice('Duo layout reset. Reopen the Duo view to restore the default column width.');
        }});

        // Add Command to Reveal Active File
        this.addCommand({
            id: 'reveal-active-file',
            name: 'Reveal Active File',
            callback: async () => {
                const file = this.app.workspace.getActiveFile() || this.lastActiveFile;
                if (!file) { new Notice('Open a note first, then reveal it in File Focus Duo.'); return; }
                await this.openFileTreeLeaf(true);
                // Run custom event
                let event = new CustomEvent(eventTypes.revealFile, {
                    detail: {
                        file,
                    },
                });
                window.dispatchEvent(event);
            },
        });

        // Add Command to create a new file under active folder path
        this.addCommand({
            id: ' create-new-note',
            name: 'Create a New Note',
            callback: async () => {
                await this.openFileTreeLeaf(true);
                let event = new CustomEvent(eventTypes.createNewNote, {
                    detail: {},
                });
                window.dispatchEvent(event);
            },
        });

        // Add event listener for vault changes
        this.app.vault.on('create', this.onCreate);
        this.app.vault.on('delete', this.onDelete);
        this.app.vault.on('modify', this.onModify);
        this.app.vault.on('rename', this.onRename);

        // Ribbon Icon For Opening
        this.refreshIconRibbon();
    }

    onunload() {
        this.voiceUnloading = true;
        const desktopVoice = this.desktopVoiceLeaf;
        this.desktopVoiceLeaf = null;
        if (desktopVoice?.view instanceof VaultVoiceView) desktopVoice.view.shutdown();
        else desktopVoice?.detach();
        this.app.workspace.detachLeavesOfType(VAULT_VOICE_VIEW_TYPE);
        for (const leaf of this.app.workspace.getLeavesOfType(VAULT_VOICE_SIDEBAR_TYPE)) {
            if (leaf.view instanceof VaultVoiceSidebarView) leaf.view.shutdown();
        }
        this.app.workspace.detachLeavesOfType(VAULT_VOICE_SIDEBAR_TYPE);
        if (this.foldController) this.stopFoldLayout();
        this.vaultVoiceModal?.shutdown();
        console.log('Unloading FJG File Focus Duo Plugin');
        this.mobileVaultChangeQueue.clear();
        this.detachFileTreeLeafs();
        // Remove event listeners
        this.app.vault.off('create', this.onCreate);
        this.app.vault.off('delete', this.onDelete);
        this.app.vault.off('modify', this.onModify);
        this.app.vault.off('rename', this.onRename);
        this.bookmarksRemoveEventListener();
    }

    // One-time, device-local import of visibility preferences only. Never copy credentials.
    async importOriginalVisibilitySettings(force = false): Promise<boolean> {
        const marker = `fjgFileFocusDuo-visibility-v1-${this.app.vault.getName()}`;
        if (!force && localStorage.getItem(marker)) return false;
        const original = (this.app as any).plugins?.plugins?.['fjg-file-focus']?.settings;
        const keys = ['excludedExtensions', 'excludedFolders', 'hideAttachments', 'attachmentsFolderName', 'showOnlySupportedFileTypes', 'folderNote', 'showRootFolder'] as const;
        if (original) {
            for (const key of keys) {
                if (typeof original[key] === typeof this.settings[key]) (this.settings as any)[key] = original[key];
            }
        }
        // Explicitly unwanted in Franklin's device screenshot; normalize leading dots and case.
        const extensions = new Set(this.settings.excludedExtensions.split(',').map(value => value.trim().replace(/^\./, '').toLowerCase()).filter(Boolean));
        extensions.add('py'); extensions.add('pyc');
        this.settings.excludedExtensions = Array.from(extensions).join(', ');
        await this.saveSettings();
        if (original) localStorage.setItem(marker, 'imported');
        return true;
    }

    async loadSettings() {
        const data = await this.loadData();
        this.settings = Object.assign({}, DEFAULT_SETTINGS, data, migrateBackendProfiles(data));
        this.settings.focusMaxRecentFiles = Number.isFinite(this.settings.focusMaxRecentFiles)
            ? Math.max(1, this.settings.focusMaxRecentFiles)
            : DEFAULT_SETTINGS.focusMaxRecentFiles;
    }

    async saveSettings() {
        if (this.settings.foldAwareLayout === true || this.foldController) this.syncFoldLayout();
        await this.saveData(this.settings);
    }

    syncFoldLayout() {
        if (this.settings.foldAwareLayout !== true || !Platform.isMobile) {
            if (this.foldController) this.stopFoldLayout();
            return;
        }
        const tuning = validateFoldTuning(this.settings);
        if (this.foldController) {
            this.foldController.update(tuning);
            return;
        }
        const controller = new FoldLayoutController(tuning);
        this.foldController = controller;
        this.foldViews = new Map();
        this.foldLayoutEvent = this.app.workspace.on('layout-change', () => controller.signal('layout-change'));
        for (const view of this.mountedFileTreeViews) this.attachFoldView(view);
        this.registerFoldTraceCommands(controller);
    }

    private attachFoldView(view: FileTreeView) {
        const controller = this.foldController;
        const views = this.foldViews;
        if (!controller || !views || views.has(view) || view.getViewType() !== this.VIEW_TYPE || !view.isReactTreeMounted()) return;
        const remeasure = () => {
            if (this.foldController === controller && views.has(view)) controller.signal('layout-commit');
        };
        views.set(view, controller.attach(view.contentEl, profile => {
            if (profile === null || this.foldController === controller) view.setFoldProfile(profile, profile === null ? undefined : remeasure);
        }));
    }

    private stopFoldLayout() {
        const controller = this.foldController;
        this.foldController = undefined;
        if (this.foldLayoutEvent) this.app.workspace.offref(this.foldLayoutEvent);
        this.foldLayoutEvent = undefined;
        this.unregisterFoldCommands?.();
        this.unregisterFoldCommands = undefined;
        this.foldTraceModal?.close();
        this.foldTraceModal = undefined;
        controller?.dispose();
        this.foldViews?.clear();
        this.foldViews = undefined;
    }

    private registerFoldTraceCommands(controller: FoldLayoutController) {
        // The public Plugin.removeCommand arrived after the plugin's minimum supported Obsidian version.
        const registry = (this.app as AppWithCommands).commands;
        const remove = typeof this.removeCommand === 'function'
            ? (id: string) => this.removeCommand(id)
            : typeof registry?.removeCommand === 'function'
                ? (id: string) => registry.removeCommand(`${this.manifest.id}:${id}`)
                : undefined;
        if (!remove) return; // Never create commands we cannot clean up.
        this.unregisterFoldCommands = () => FOLD_COMMAND_IDS.forEach(remove);
        this.addCommand({ id: FOLD_COMMAND_IDS[0], name: 'Inspect local fold trace', callback: () => {
            if (this.foldController !== controller) return;
            this.foldTraceModal?.close();
            const modal = new Modal(this.app);
            modal.setTitle('Duo fold trace');
            let pose: FoldPose = 'unlabeled';
            new Setting(modal.contentEl).setName('Record a manual pose label').setDesc('A label you choose, not a detected hinge state.')
                .addDropdown(dropdown => {
                    for (const label of FOLD_POSES) dropdown.addOption(label, label);
                    dropdown.setValue(pose).onChange(value => { pose = value as FoldPose; });
                }).addButton(button => button.setButtonText('Record pose').onClick(() => {
                    if (this.foldController !== controller) return;
                    controller.setPose(pose);
                    details.setText(controller.traceText());
                }));
            const details = modal.contentEl.createEl('pre', { text: controller.traceText() });
            this.foldTraceModal = modal;
            modal.open();
        }});
        this.addCommand({ id: FOLD_COMMAND_IDS[1], name: 'Copy local fold trace', callback: async () => {
            if (this.foldController !== controller) return;
            try { await navigator.clipboard.writeText(controller.traceText()); new Notice('Duo fold trace copied.'); }
            catch { new Notice('Could not copy the Duo fold trace. Try the local save command.'); }
        }});
        this.addCommand({ id: FOLD_COMMAND_IDS[2], name: 'Save fold trace in this vault', callback: () => {
            if (this.foldController === controller) void this.saveFoldTrace(controller);
        }});
    }

    private async saveFoldTrace(controller: FoldLayoutController) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const trace = controller.traceText();
        for (let attempt = 0; attempt < 8; attempt++) {
            if (this.foldController !== controller) return;
            const path = `Duo fold trace ${stamp}${attempt ? `-${attempt}` : ''}.json`;
            try {
                if (await this.app.vault.adapter.exists(path)) continue;
                if (this.foldController !== controller) return;
                await this.app.vault.create(path, trace);
                new Notice('Duo fold trace saved in this vault.');
                return;
            } catch {
                if (await this.app.vault.adapter.exists(path).catch(() => false)) continue;
                break;
            }
        }
        if (this.foldController === controller) new Notice('Could not save the Duo fold trace. No existing note was changed.');
    }

    async setFollowActiveFile(value: boolean) {
        this.settings.followActiveFile = value;
        window.dispatchEvent(new CustomEvent(eventTypes.followActiveFileChange, { detail: { value } }));
        await this.saveSettings();

        if (value && this.shouldFollowActiveFile()) {
            this.dispatchActiveFileChange(this.app.workspace.getActiveFile());
        }
    }

    /** Register in the real right-hand sidebar selector without revealing it at startup. */
    async openVaultVoiceSidebar(reveal = true): Promise<boolean> {
        if (this.voiceUnloading) return false;
        const workspace = this.app.workspace;
        if (!this.sidebarVoiceOpening) {
            this.sidebarVoiceOpening = (async () => {
                const existing = workspace.getLeavesOfType(VAULT_VOICE_SIDEBAR_TYPE)[0];
                if (existing) return existing;
                const leaf = workspace.getRightLeaf(false);
                if (!leaf) return null;
                try {
                    await leaf.setViewState({ type: VAULT_VOICE_SIDEBAR_TYPE });
                    if (this.voiceUnloading) { leaf.detach(); return null; }
                    return leaf;
                } catch { leaf.detach(); return null; }
            })();
        }
        const opening = this.sidebarVoiceOpening;
        try {
            const leaf = await opening;
            if (!leaf || this.voiceUnloading) {
                if (reveal && !this.voiceUnloading) new Notice('Talk to Vault could not open the right sidebar.');
                return false;
            }
            if (reveal) {
                await workspace.revealLeaf(leaf);
                if (leaf.view instanceof VaultVoiceSidebarView) leaf.view.refreshContext();
            }
            return true;
        } catch {
            if (reveal && !this.voiceUnloading) new Notice('Talk to Vault could not reveal the right sidebar.');
            return false;
        } finally { if (this.sidebarVoiceOpening === opening) this.sidebarVoiceOpening = undefined; }
    }

    openFolderVoice(selection: VoiceSelection): boolean {
        const folder = selection.folderScope;
        if (this.voiceUnloading || !folder || !canRead(folder) || !(this.app.vault.getAbstractFileByPath(folder) instanceof TFolder)) return false;
        this.openVaultVoice({ ...selection, folder, note: '' });
        return true;
    }

    openVaultVoice(selection: VoiceSelection = { folder: '', note: '' }): void {
        if (this.voiceUnloading) return;
        if (!Platform.isMobile) { void this.openDesktopVaultVoice(selection); return; }
        if (this.vaultVoiceModal) {
            if (this.vaultVoiceModal.folderScope === selection.folderScope) {
                this.vaultVoiceModal.setPreviewDestination(selection.previewResult); this.vaultVoiceModal.restoreChat(); return;
            }
            this.vaultVoiceModal.shutdown();
        }
        const modal = new VaultVoiceModal(this.app, this, selection, () => {
            if (this.vaultVoiceModal === modal) this.vaultVoiceModal = null;
        });
        this.vaultVoiceModal = modal;
        try { modal.openResponsive(); }
        catch {
            try { modal.shutdown(); } catch { /* release the broken launch so the next tap can retry */ }
            if (this.vaultVoiceModal === modal) this.vaultVoiceModal = null;
            new Notice('Talk to Vault could not create its chat window. Close and reopen Obsidian and try again.');
        }
    }

    private async openDesktopVaultVoice(selection: VoiceSelection): Promise<void> {
        if (this.desktopVoiceOpening) {
            this.pendingDesktopVoice = selection;
            return;
        }
        const workspace = this.app.workspace;
        this.desktopVoiceOpening = true;
        let created: WorkspaceLeaf | null = null;
        try {
            if (this.desktopVoiceLeaf) {
                const view = this.desktopVoiceLeaf.view;
                const anchor = desktopVoiceAnchor(workspace);
                if (view instanceof VaultVoiceView && anchor) view.attachConversation(anchor, selection);
                await workspace.revealLeaf(this.desktopVoiceLeaf);
                return;
            }
            // A workspace saved with a former chat may restore a dormant tab.
            // Never resume old audio or add a duplicate chat split.
            workspace.detachLeavesOfType(VAULT_VOICE_VIEW_TYPE);
            const anchor = desktopVoiceAnchor(workspace);
            if (!anchor || anchor.getRoot() !== workspace.rootSplit) throw new Error('Main workspace unavailable.');
            const initialNote = anchor.getViewState().state?.file;
            const leaf = created = workspace.createLeafBySplit(anchor, 'vertical', true);
            this.desktopVoiceLeaf = leaf;
            await leaf.setViewState({ type: VAULT_VOICE_VIEW_TYPE, active: true });
            if (typeof leaf.loadIfDeferred === 'function') await leaf.loadIfDeferred();
            if (this.voiceUnloading || this.desktopVoiceLeaf !== leaf) return;
            if (!(leaf.view instanceof VaultVoiceView)) throw new Error('Vault conversation view unavailable.');
            leaf.view.attachConversation(anchor, {
                ...selection, note: selection.note || (typeof initialNote === 'string' ? initialNote : ''),
            });
            await workspace.revealLeaf(leaf);
        } catch {
            if (created && this.desktopVoiceLeaf === created) {
                created.detach();
                this.desktopVoiceLeaf = null;
            }
            if (!this.voiceUnloading) new Notice('Could not open Talk to Your Vault in the main workspace.');
        } finally {
            this.desktopVoiceOpening = false;
            const pending = this.pendingDesktopVoice;
            this.pendingDesktopVoice = undefined;
            if (pending && !this.voiceUnloading) void this.openDesktopVaultVoice(pending);
        }
    }

    async resolveVoiceApiKey(): Promise<string> {
        if (this.settings.liveApiKey?.trim()) return this.settings.liveApiKey.trim();
        // Called only after the user chooses the session's explicit shared-key Start button.
        // Read the saved value without invoking Objective Manager's recovery/persistence logic.
        try {
            const saved = JSON.parse(await this.app.vault.adapter.read(`${this.app.vault.configDir}/plugins/fjg-task-manager/data.json`));
            return typeof saved.openAiApiKey === 'string' ? saved.openAiApiKey.trim() : '';
        } catch { return ''; }
    }

    getMobilePerformancePolicy = (explicitlyOpened = false) =>
        getMobilePerformancePolicy({
            enabled: this.settings?.mobilePerformanceMode ?? DEFAULT_SETTINGS.mobilePerformanceMode,
            isMobile: Platform.isMobile,
            openViewOnStart: this.settings?.openViewOnStart ?? DEFAULT_SETTINGS.openViewOnStart,
            explicitlyOpened,
            mountedViewCount: this.mountedFileTreeViews.size,
        });

    isMobilePerformanceModeEnabled = () => this.getMobilePerformancePolicy().active;

    shouldBuildFolderTreeRecursively = () => this.getMobilePerformancePolicy().buildFolderTreeRecursively;

    registerMountedFileTreeView = (view: FileTreeView) => {
        this.mountedFileTreeViews.add(view);
        if (this.foldController) this.attachFoldView(view);
    };

    unregisterMountedFileTreeView = (view: FileTreeView) => {
        this.mountedFileTreeViews.delete(view);
        if (this.foldViews) {
            this.foldViews.get(view)?.();
            this.foldViews.delete(view);
        }
        if (this.isMobilePerformanceModeEnabled() && this.mountedFileTreeViews.size === 0) {
            this.mobileVaultChangeQueue.clear();
        }
    };

    applyMobilePerformanceModeChange = async () => {
        if (!Platform.isMobile) return;

        this.mobileVaultChangeQueue.clear();
        this.detachFileTreeLeafs();
        if (this.settings.openViewOnStart) {
            await this.openFileTreeLeaf(false);
        }
    };

    openFocusPanel = async (view: FileTreeViewMode) => {
        await this.openFileTreeLeaf(true);
        window.dispatchEvent(new CustomEvent(eventTypes.openFocusPanel, { detail: { view } }));
    };

    deleteCurrentFile = async () => {
        const commands = (this.app as any).commands;
        if (!commands?.commands?.[DELETE_CURRENT_FILE_COMMAND_ID] || !commands?.executeCommandById) {
            new Notice('Delete current file is not available.');
            return;
        }

        await Promise.resolve(commands.executeCommandById(DELETE_CURRENT_FILE_COMMAND_ID));
    };

    revealFolderPath = async (folderPath: string, options?: { useExistingPane?: boolean }) => {
        const folder = this.app.vault.getAbstractFileByPath(folderPath);
        if (!(folder instanceof TFolder)) {
            throw new Error(`Folder not found: ${folderPath}`);
        }

        if (Platform.isMobile && !options?.useExistingPane) {
            const workspace = this.app.workspace;
            const tabs = workspace.getLeavesOfType(this.VIEW_TYPE)
                .filter(leaf => leaf.getRoot() === workspace.rootSplit);
            let target = tabs.find(leaf => leaf === workspace.activeLeaf) ?? tabs[0];
            if (!target) {
                target = workspace.getLeaf('tab');
                await target.setViewState({ type: this.VIEW_TYPE, active: true });
            }
            await workspace.revealLeaf(target);
            await this.hydrateFileTreeLeaf(target, true);
            if (!this.isFileTreeViewReady(target)) throw new Error('FJG File Focus Duo tab is not ready.');
            const view = target.view as FileTreeView;
            view.activate();
            workspace.setActiveLeaf(target, { focus: false });
            for (let attempt = 0; attempt < 24 && !this.folderRevealListeners.has(view); attempt += 1) {
                await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
            }
            const reveal = this.folderRevealListeners.get(view);
            if (!reveal) throw new Error('FJG File Focus Duo tab is not ready.');
            reveal(folder);
            return;
        }

        await this.openFileTreeLeaf(true);
        if (this.folderRevealListeners.size === 0) {
            throw new Error('FJG File Focus Duo view is not ready.');
        }
        this.folderRevealListeners.forEach((listener) => listener(folder));
    };

    registerFolderRevealListener = (view: FileTreeView, listener: (folder: TFolder) => void) => {
        this.folderRevealListeners.set(view, listener);
        return () => {
            if (this.folderRevealListeners.get(view) === listener) this.folderRevealListeners.delete(view);
        };
    };

    bookmarksEventHandler = async (event: Event) => {
        // Find the tree-item that includes the bookmarks plugin title
        let treeItem: Element = (event.target as any).closest('.tree-item');
        if (!treeItem) return;
        // If it exists, get the title of the bookmark
        let dataPath: string = treeItem.getAttribute('data-path');
        if (!dataPath || dataPath === '') return;
        // Find the bookmark from the items
        let bookmarkItem = getBookmarkTitle(dataPath);
        // Create Custom Menu only if Shift is Used
        if ((event as any).shiftKey) {
            if (!bookmarkItem) return;
            event.stopImmediatePropagation();
            if (bookmarkItem.type === 'file') {
                await this.openFileTreeLeaf(true);
                // Dispatch Reveal File Event
                let customEvent = new CustomEvent(eventTypes.revealFile, {
                    detail: {
                        file: this.app.vault.getAbstractFileByPath(bookmarkItem.path),
                    },
                });
                window.dispatchEvent(customEvent);
            } else if (bookmarkItem.type === 'folder') {
                event.stopImmediatePropagation();
                await this.openFileTreeLeaf(true);
                // Dispatch Reveal Folder Event
                let customEvent = new CustomEvent(eventTypes.revealFolder, {
                    detail: {
                        folder: this.app.vault.getAbstractFileByPath(bookmarkItem.path),
                    },
                });
                window.dispatchEvent(customEvent);
            } else {
                new Notice('Not a file or folder');
            }
        }
    };

    getBookmarksLeafElement = (): Element => {
        return document.querySelector('.workspace-leaf-content[data-type="bookmarks"]');
    };

    bookmarksAddEventListener = () => {
        let bookmarkLeafElement = this.getBookmarksLeafElement();
        if (bookmarkLeafElement) {
            bookmarkLeafElement.addEventListener('click', this.bookmarksEventHandler, true);
        }
    };

    bookmarksRemoveEventListener = () => {
        let bookmarkLeafElement = this.getBookmarksLeafElement();
        if (bookmarkLeafElement) {
            bookmarkLeafElement.removeEventListener('click', this.bookmarksEventHandler, true);
        }
    };

    triggerVaultChangeEvent = (file: TAbstractFile, changeType: VaultChange, oldPath?: string) => {
        if (this.isConfigFile(file)) return;
        const detail: VaultChangeDetail = {
            file,
            changeType,
            oldPath: oldPath ?? '',
        };
        const policy = this.getMobilePerformancePolicy();
        if (policy.active) {
            if (!policy.dispatchViewRefreshes) return;
            if (changeType === 'modify') {
                this.mobileVaultChangeQueue.enqueue(detail);
            } else {
                this.mobileVaultChangeQueue.flush();
                window.dispatchEvent(new CustomEvent(eventTypes.vaultChanges, { detail: { changes: [detail] } }));
            }
            return;
        }

        window.dispatchEvent(new CustomEvent(eventTypes.vaultChange, { detail }));
    };

    isConfigFile(file: TAbstractFile) {
        const configDir = this.app.vault.configDir;
        return file.path === configDir || file.path.startsWith(`${configDir}/`);
    }

    onCreate = (file: TAbstractFile) => {
        this.triggerVaultChangeEvent(file, 'create', '');
        if (isMarkdownFile(file)) {
            window.setTimeout(() => {
                this.ensureManagedNoteProperties(file);
            }, 500);
        }
    };
    onDelete = (file: TAbstractFile) => this.triggerVaultChangeEvent(file, 'delete', '');
    onModify = (file: TAbstractFile) => this.triggerVaultChangeEvent(file, 'modify', '');
    onRename = (file: TAbstractFile, oldPath: string) => {
        this.triggerVaultChangeEvent(file, 'rename', oldPath);
        if (isMarkdownFile(file)) {
            this.ensureManagedNoteProperties(file);
        }
    };

    onFileOpen = (file: TFile | null) => {
        if (file) {
            this.lastActiveFile = file;
            if (Platform.isMobile) rememberMobileFolderDocument(this.app.workspace, this.app.workspace.activeLeaf);
        }
        if (this.shouldFollowActiveFile()) this.dispatchActiveFileChange(file);
    };

    shouldFollowActiveFile = () => this.settings.followActiveFile && !Platform.isMobile;

    dispatchActiveFileChange = (file: TFile | null) => {
        if (!file) return;
        window.dispatchEvent(new CustomEvent(eventTypes.activeFileChange, { detail: { filePath: file.path } }));
    };

    ensureManagedNoteProperties = async (file: TAbstractFile) => {
        if (!isMarkdownFile(file) || this.isConfigFile(file)) return;

        try {
            await ensureNoteProperties(this, file);
        } catch (error) {
            console.error('FJG File Focus Duo note property update failed:', error);
        }
    };

    refreshIconRibbon = () => {
        this.ribbonMutationObserver?.disconnect();
        this.ribbonIconEl?.remove();
        this.inboxMorningBriefRibbonIconEl?.remove();
        if (this.settings.ribbonIcon) {
            this.ribbonIconEl = this.addRibbonIcon(this.ICON, 'FJG File Focus Duo', async () => {
                await this.openFileTreeLeaf(true);
            });
            this.inboxMorningBriefRibbonIconEl = this.addRibbonIcon('sunrise', 'Open Inbox Morning Brief', async () => {
                await this.openInboxMorningBrief();
            });
            // Do not compete with the original plugin's pinned ribbon position.
            // Both commands remain available; Obsidian owns the order of Duo's icons.
        }
    };

    openInboxMorningBrief = async () => {
        const file = this.app.vault.getAbstractFileByPath(INBOX_MORNING_BRIEF_PATH);
        if (!(file instanceof TFile)) {
            new Notice(`Inbox Morning Brief not found: ${INBOX_MORNING_BRIEF_PATH}`);
            return;
        }

        await this.app.workspace.getLeaf(this.app.workspace.activeLeaf?.view?.getViewType() === this.VIEW_TYPE).openFile(file);
    };

    // Only on layout ready: never reclaim the drawer on navigation or resume.
    private async selectStartupSidebar(mobile: boolean, attach: boolean, reveal: boolean) {
        if (this.voiceUnloading) return;
        const workspace = this.app.workspace;
        const prefer = mobile && this.settings.preferMobileQuickActions;
        if (attach) await this.openFileTreeLeaf(prefer ? false : reveal);
        if (!prefer || this.voiceUnloading) return;
        const drawer = workspace.leftSplit;
        const type = 'fjg-vcc-companion-actions';
        // Companion may still be attaching its leaf during layout restoration.
        for (const delay of [0, 50, 150, 300, 500, 750]) {
            if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
            if (this.voiceUnloading) return;
            const companion = (this.app as any).plugins?.plugins?.['fjg-vault-center-companion'];
            if (!companion?.quickActionsAvailable) continue;
            const target = workspace.getLeavesOfType(type).find(l => l.parent === drawer || l.getRoot() === drawer);
            if (!target) continue;
            const wasClosed = drawer.collapsed;
            try {
                await workspace.revealLeaf(target);
                return;
            } catch (error) {
                console.warn('Unable to select Vault Center Quick Actions', error);
                break;
            } finally {
                if (wasClosed) drawer.collapse();
            }
        }
        if (attach && reveal && !this.voiceUnloading) await this.openFileTreeLeaf(true);
    }

    openFileTreeLeaf = async (showAfterAttach: boolean) => {
        const policy = this.getMobilePerformancePolicy(showAfterAttach);
        let leafs = await this.hydrateRestoredFileTreeLeafs(policy.mountReactTree);
        for (const leaf of leafs.filter((candidate) => !this.isFileTreeViewReady(candidate))) {
            leaf.detach();
        }
        leafs = leafs.filter((leaf) => this.isFileTreeViewReady(leaf));

        if (leafs.length == 0) {
            const leaf = this.app.workspace.getLeftLeaf(false);
            if (!leaf) throw new Error('FJG File Focus Duo could not create a left-sidebar view.');
            await leaf.setViewState({ type: this.VIEW_TYPE });
            await this.hydrateFileTreeLeaf(leaf, true);
            leafs = [leaf];
        }

        if (showAfterAttach || !this.isMobilePerformanceModeEnabled()) {
            leafs.forEach((leaf) => (leaf.view as FileTreeView).activate());
        }
        if (showAfterAttach) {
            // Revealing every copy races a tab against the sidebar on mobile.
            const target = leafs.find(leaf => leaf.getRoot() === this.app.workspace.leftSplit) || leafs.find(leaf => leaf === this.app.workspace.activeLeaf) || leafs[0];
            if (Platform.isMobile) await this.app.workspace.revealLeaf(target);
            else await Promise.all(leafs.map((leaf) => this.app.workspace.revealLeaf(leaf)));
            await this.waitForFileTreeViewReady();
        }
    };

    isFileTreeViewReady = (leaf: WorkspaceLeaf) => typeof (leaf.view as FileTreeView).activate === 'function';

    hydrateFileTreeLeaf = async (leaf: WorkspaceLeaf, forceLoad = false): Promise<void> => {
        if (this.isFileTreeViewReady(leaf) || this.hydratingFileTreeLeaves.has(leaf)) return;
        if (!forceLoad) return;

        this.hydratingFileTreeLeaves.add(leaf);
        try {
            // Obsidian Mobile restores background custom tabs as DeferredView
            // instances. Explicitly load the selected File Focus tab before
            // falling back to rebinding it; otherwise its native tab can be
            // present while its content area remains blank after a cold launch.
            if (leaf.isDeferred && typeof leaf.loadIfDeferred === 'function') {
                await leaf.loadIfDeferred();
            }
            if (this.isFileTreeViewReady(leaf)) return;

            await leaf.setViewState({ type: 'empty' });
            await leaf.setViewState({ type: this.VIEW_TYPE, active: Platform.isMobile });
            if (leaf.isDeferred && typeof leaf.loadIfDeferred === 'function') {
                await leaf.loadIfDeferred();
            }
        } catch (error) {
            console.error('FJG File Focus Duo could not rehydrate a restored sidebar leaf:', error);
        } finally {
            this.hydratingFileTreeLeaves.delete(leaf);
        }
    };

    hydrateRestoredFileTreeLeafs = async (forceLoad = false): Promise<WorkspaceLeaf[]> => {
        const leafs = this.app.workspace.getLeavesOfType(this.VIEW_TYPE);
        for (const leaf of leafs) {
            await this.hydrateFileTreeLeaf(leaf, forceLoad);
        }
        return leafs;
    };

    scheduleRestoredLeafHydration = () => {
        const retryDelays = Platform.isMobile ? [0, 250, 1000, 3000, 7000, 15000] : [0, 100, 500, 1500];
        retryDelays.forEach((delay) => {
            const timeoutId = window.setTimeout((): void => {
                void this.hydrateRestoredFileTreeLeafs(this.getMobilePerformancePolicy().mountReactTree);
            }, delay);
            this.register(() => window.clearTimeout(timeoutId));
        });
    };

    waitForFileTreeViewReady = async () => {
        for (let attempt = 0; attempt < 24 && this.folderRevealListeners.size === 0; attempt += 1) {
            await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        }
    };

    detachFileTreeLeafs = () => {
        let leafs = this.app.workspace.getLeavesOfType(this.VIEW_TYPE);
        for (let leaf of leafs) {
            const view = leaf.view as FileTreeView;
            if (typeof view.destroy === 'function') view.destroy();
            leaf.detach();
        }
    };

    refreshTreeLeafs = () => {
        this.detachFileTreeLeafs();
        this.openFileTreeLeaf(true);
    };
}
