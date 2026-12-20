export type VoiceSelection = {
  folder: string;
  note: string;
  folderScope?: string;
  allowSource?: (path: string) => boolean;
  previewResult?: (path: string) => Promise<boolean>;
};

/** A dashboard launch owns its result destination. Never fall back to a tab. */
export async function openHostedVoiceResult(
  preview: NonNullable<VoiceSelection['previewResult']>, path: string,
): Promise<'note'> {
  if (!await preview(path)) throw new Error('This file is not available in Vault Control Center.');
  return 'note';
}

export function folderContains(folder: string, path: string): boolean {
  return !!folder && path.startsWith(folder + '/');
}

export function voiceNoteContext(selection: VoiceSelection, activePath: string = ''): string {
  const path = selection.note || activePath;
  if (selection.folderScope && (!folderContains(selection.folderScope, path) || selection.allowSource?.(path) === false)) return '';
  return path;
}

export function voicePanelTitle(selection: VoiceSelection): string {
  return selection.folderScope ? 'Talk to Folder' : 'Talk to your vault';
}
