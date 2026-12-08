import type { App, TFile, WorkspaceLeaf } from 'obsidian';

export const OBJECTIVE_CARD_VIEW = 'fjg-task-manager-objective-card';
type ObjectiveManager = {
  resolveVoiceObjective(file: TFile): string | undefined;
  showVoiceObjective(leaf: WorkspaceLeaf, id: string, file: TFile): Promise<void>;
};
export type OpenedVaultResult = 'objective' | 'note';

export function objectiveCardFor(app: App, file: TFile) {
  if (file.extension !== 'md') return;
  const manager = (app as App & { plugins?: { getPlugin?(id: string): Partial<ObjectiveManager> | undefined } })
    .plugins?.getPlugin?.('fjg-task-manager');
  if (typeof manager?.resolveVoiceObjective !== 'function' || typeof manager.showVoiceObjective !== 'function') return;
  const id = manager.resolveVoiceObjective(file);
  if (!id) return;
  return { id, viewType: OBJECTIVE_CARD_VIEW, open: (leaf: WorkspaceLeaf) => manager.showVoiceObjective!(leaf, id, file) };
}
