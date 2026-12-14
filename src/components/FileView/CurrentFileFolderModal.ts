import { Modal, Notice, Platform, TAbstractFile, TFile, TFolder } from 'obsidian';
import type FileTreeAlternativePlugin from 'main';
import { openMobileFolderFile } from 'utils/mobileFolderOpen';
import { settingListToArray, shouldExcludeFile, shouldExcludeFolder } from 'utils/Utils';

export function openCurrentFileFolder(plugin: FileTreeAlternativePlugin, file = plugin.app.workspace.getActiveFile()): void {
    if (!(file instanceof TFile) || !(file.parent instanceof TFolder)) {
        new Notice('Open a file first to browse its folder.');
        return;
    }
    new CurrentFileFolderModal(plugin, file.parent, file).open();
}

const PAGE_SIZE = 80;
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Local, read-only browse window. Does not change the sidebar's selected folder. */
export class CurrentFileFolderModal extends Modal {
    private history: TFolder[];
    private position = 0;
    private limit = PAGE_SIZE;
    private pathLabel!: HTMLElement;
    private results!: HTMLElement;
    private search!: HTMLInputElement;
    private back!: HTMLButtonElement;
    private forward!: HTMLButtonElement;
    private up!: HTMLButtonElement;
    private closed = false;

    constructor(private plugin: FileTreeAlternativePlugin, folder: TFolder, private source: TFile) {
        super(plugin.app);
        this.history = [folder];
        this.modalEl.classList.add('fjgduo-modal', 'duo-current-folder-modal');
        this.modalEl.dataset.ignoreSwipe = 'true';
    }

    private get folder(): TFolder { return this.history[this.position]; }

    onOpen(): void {
        this.titleEl.textContent = 'Browse current file’s folder';
        const doc = this.contentEl.ownerDocument;
        this.pathLabel = doc.createElement('p');
        this.pathLabel.className = 'duo-current-folder-path';
        this.pathLabel.setAttribute('aria-live', 'polite');
        const nav = doc.createElement('div');
        nav.className = 'duo-current-folder-nav';
        this.back = this.button(nav, 'Back', () => this.step(-1));
        this.forward = this.button(nav, 'Forward', () => this.step(1));
        this.up = this.button(nav, 'Up one folder', () => { if (this.folder.parent) this.enter(this.folder.parent); });
        this.search = doc.createElement('input');
        this.search.type = 'search';
        this.search.placeholder = 'Filter this folder…';
        this.search.setAttribute('aria-label', 'Filter this folder');
        this.search.addEventListener('input', () => { this.limit = PAGE_SIZE; this.render(true); });
        this.results = doc.createElement('div');
        this.results.className = 'duo-current-folder-results';
        this.contentEl.append(this.pathLabel, nav, this.search, this.results);
        this.render(true);
    }

    onClose(): void {
        this.closed = true;
        this.contentEl.replaceChildren();
    }

    private button(host: HTMLElement, title: string, run: () => void): HTMLButtonElement {
        const button = host.ownerDocument.createElement('button');
        button.type = 'button';
        button.textContent = title;
        button.addEventListener('click', run);
        host.appendChild(button);
        return button;
    }

    private exists(folder: TFolder): boolean {
        return folder.isRoot() ? this.app.vault.getRoot() === folder
            : this.app.vault.getAbstractFileByPath(folder.path) === folder;
    }

    private step(direction: -1 | 1): void {
        let next = this.position + direction;
        while (next >= 0 && next < this.history.length && !this.exists(this.history[next])) next += direction;
        if (next < 0 || next >= this.history.length) return;
        this.position = next;
        this.reset();
    }

    private enter(folder: TFolder): void {
        if (!this.exists(folder)) { new Notice('That folder is no longer available.'); this.render(true); return; }
        this.history.splice(this.position + 1, this.history.length, folder);
        this.position++;
        this.reset();
    }

    private reset(): void {
        this.limit = PAGE_SIZE;
        this.search.value = '';
        this.render(true);
    }

    private render(resetScroll: boolean): void {
        if (this.closed) return;
        const folder = this.folder;
        this.pathLabel.textContent = folder.isRoot() ? 'Vault root' : folder.path;
        this.back.disabled = !this.history.slice(0, this.position).some(item => this.exists(item));
        this.forward.disabled = !this.history.slice(this.position + 1).some(item => this.exists(item));
        this.up.disabled = !folder.parent || !this.exists(folder.parent);
        const previousScroll = resetScroll ? 0 : this.results.scrollTop;
        this.results.replaceChildren();
        const query = this.search.value.trim().toLocaleLowerCase();
        const excludedFolders = settingListToArray(this.plugin.settings.excludedFolders);
        const excludedExtensions = settingListToArray(this.plugin.settings.excludedExtensions);
        const entries = this.exists(folder) ? folder.children.filter(item => {
            if (!item.name.toLocaleLowerCase().includes(query)) return false;
            if (item instanceof TFolder) return !shouldExcludeFolder(item, this.plugin, excludedFolders);
            return item instanceof TFile && !shouldExcludeFile({ file: item, plugin: this.plugin, excludedFolders, excludedExtensions });
        }).sort((a, b) => Number(b instanceof TFolder) - Number(a instanceof TFolder) || byName.compare(a.name, b.name)) : [];
        for (const entry of entries.slice(0, this.limit)) this.addRow(entry);
        if (entries.length > this.limit) this.button(this.results, 'Show more', () => { this.limit += PAGE_SIZE; this.render(false); });
        if (!entries.length) this.results.textContent = !this.exists(folder) ? 'This folder is no longer available.' : query ? 'No matching files or folders.' : 'No visible files or folders.';
        this.results.scrollTop = previousScroll;
    }

    private addRow(entry: TAbstractFile): void {
        const folder = entry instanceof TFolder;
        const button = this.button(this.results, entry.name, () => {
            if (entry instanceof TFolder) this.enter(entry);
            else if (entry instanceof TFile) this.openFile(entry);
        });
        button.className = 'duo-current-folder-row';
        button.setAttribute('aria-label', `Open ${folder ? 'folder' : 'file'}: ${entry.name}`);
        const badge = button.ownerDocument.createElement('span');
        badge.textContent = folder ? 'Folder ›' : entry === this.source ? 'Current file' : '';
        if (entry === this.source) button.setAttribute('aria-current', 'true');
        if (badge.textContent) button.appendChild(badge);
    }

    private openFile(file: TFile): void {
        if (this.app.vault.getAbstractFileByPath(file.path) !== file || file.parent !== this.folder) {
            new Notice('That file is no longer in this folder.');
            this.render(true);
            return;
        }
        this.close();
        if (file === this.app.workspace.getActiveFile()) return;
        if (Platform.isMobile) void openMobileFolderFile(this.app, file.path);
        else void this.app.workspace.getLeaf('tab').openFile(file).catch(() => new Notice('Could not open that file.'));
    }
}
