import { Notice, Platform, type App } from 'obsidian';

const TOOLBAR_ID = 'fjg-note-navigator-toolbar';
type OpenFile = (exactPath: string) => void | Promise<void>;
type Toolbar = { openFolderNavigatorForFile?: (exactPath: string, onOpenFile?: OpenFile) => boolean };
type Host = { plugins?: { getPlugin?: (id: string) => Toolbar | undefined } };

export type BrowseResultFolder = (exactPath: string) => void;

/** Use the real Folder Navigator with the result's exact path, not the active editor. */
export function resultFolderBrowser(app: App, openFile: OpenFile): BrowseResultFolder {
  return (exactPath) => {
    const toolbar = (app as unknown as Host).plugins?.getPlugin?.(TOOLBAR_ID);
    if (!toolbar?.openFolderNavigatorForFile) {
      new Notice('Enable or update FJG Note Navigator Toolbar to browse this result’s folder.');
      return;
    }
    try {
      if (!toolbar.openFolderNavigatorForFile(exactPath, openFile)) new Notice('This result moved or is no longer available. Search again.');
    } catch {
      new Notice('Folder Navigator could not open this result’s folder.');
    }
  };
}

/** Modifier intent wins before the normal file navigation or loading state. */
export function handleResultFolderGesture(event: MouseEvent, path: string, browse: BrowseResultFolder): boolean {
  if (!event.shiftKey) return false;
  event.preventDefault();
  event.stopPropagation();
  browse(path);
  return true;
}

export function addMobileResultFolderButton(parent: HTMLElement, path: string, browse: BrowseResultFolder): void {
  if (!Platform.isMobile) return;
  const button = parent.createEl('button', { cls: 'fjgduo-vault-browse-result-folder', text: 'Browse folder',
    attr: { type: 'button', 'aria-label': `Browse folder for ${path}`, 'data-ignore-swipe': '' } });
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    browse(path);
  });
}
