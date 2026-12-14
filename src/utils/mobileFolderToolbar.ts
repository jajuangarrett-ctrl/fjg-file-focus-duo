export const BROWSE_CURRENT_FOLDER_COMMAND = 'browse-current-file-folder';
export const BROWSE_CURRENT_FOLDER_NAME = 'Browse Current File’s Folder';

type ToolbarConfig = { getConfig?: (key: string) => unknown; setConfig?: (key: string, value: string[]) => void };
type ToolbarStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Plugs into Obsidian’s normal toolbar config, without changing other commands or pinning the order permanently. */
export function installMobileFolderToolbar(vault: ToolbarConfig, vaultName: string, pluginId: string, storage: ToolbarStorage): boolean {
    const marker = `${pluginId}:mobile-folder-toolbar-installed:${vaultName}`;
    const key = 'mobileToolbarCommands';
    const command = `${pluginId}:${BROWSE_CURRENT_FOLDER_COMMAND}`;
    try {
        if (storage.getItem(marker) || !vault.getConfig || !vault.setConfig) return false;
        const original = vault.getConfig(key);
        if (!Array.isArray(original) || !original.every(item => typeof item === 'string')) return false;
        const next = original.filter(item => item !== command);
        next.splice(2, 0, command);
        if (next.length !== original.length || next.some((item, index) => item !== original[index])) vault.setConfig(key, next);
        storage.setItem(marker, '1');
        return true;
    } catch {
        // On unsupported versions the normal command and sidebar buttons still work.
        return false;
    }
}
