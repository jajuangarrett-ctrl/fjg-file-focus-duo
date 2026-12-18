export type VoiceSelection = {
  folder: string;
  note: string;
  previewResult?: (path: string) => Promise<boolean>;
};

/** A dashboard launch owns its result destination. Never fall back to a tab. */
export async function openHostedVoiceResult(
  preview: NonNullable<VoiceSelection['previewResult']>, path: string,
): Promise<'note'> {
  if (!await preview(path)) throw new Error('This file is not available in Vault Control Center.');
  return 'note';
}
