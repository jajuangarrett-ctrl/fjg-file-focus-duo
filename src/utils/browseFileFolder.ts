import { Notice, Platform, TFile, TFolder, type App } from 'obsidian';
import { openMobileFolderFile } from './mobileFolderOpen';
import { openFile } from './newFile';
import { TFile2OZFile } from './Utils';

type Navigator = {
    openFolderNavigatorAtPath?: (path: string, onOpenFile: (path: string) => Promise<void>) => boolean;
    openFolderNavigatorForFile?: (path: string, onOpenFile: (path: string) => Promise<void>) => boolean;
};
type Host = { plugins?: { getPlugin?: (id: string) => Navigator | undefined } };

/** Browse the clicked entry's real parent, never the currently active editor. */
export function browseDuoFileFolder(app: App, path: string): void {
    const file = app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile) || !(file.parent instanceof TFolder)) {
        new Notice('That file is no longer available.');
        return;
    }
    const navigator = (app as unknown as Host).plugins?.getPlugin?.('fjg-note-navigator-toolbar');
    if (!navigator?.openFolderNavigatorAtPath && !navigator?.openFolderNavigatorForFile) {
        new Notice('Enable or update FJG Note Navigator Toolbar to browse this folder.');
        return;
    }
    const showFile = async (selectedPath: string): Promise<void> => {
        const selected = app.vault.getAbstractFileByPath(selectedPath);
        if (!(selected instanceof TFile)) throw new Error('That file is no longer available.');
        if (Platform.isMobile) await openMobileFolderFile(app, selected.path);
        else await openFile({ file: TFile2OZFile(selected), app, newLeaf: false });
    };
    try {
        const opened = navigator.openFolderNavigatorAtPath
            ? navigator.openFolderNavigatorAtPath(file.parent.path, showFile)
            : navigator.openFolderNavigatorForFile?.(file.path, showFile);
        if (!opened) new Notice('That folder is no longer available.');
    } catch {
        new Notice('Folder Navigator could not open this folder.');
    }
}

export function handleDuoFileFolderGesture(
    event: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean; preventDefault(): void; stopPropagation(): void },
    app: App,
    path: string,
): boolean {
    if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false;
    event.preventDefault();
    event.stopPropagation();
    browseDuoFileFolder(app, path);
    return true;
}
