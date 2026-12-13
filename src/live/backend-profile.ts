export const ASTRA_MODEL = 'gpt-6.3-astra';
const PREVIOUS_DEFAULT = 'gpt-5.6-terra';
export const REASONING_EFFORTS = ['default', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ReasoningEffort = typeof REASONING_EFFORTS[number];
type BackendSettings = {liveBackendModel: string; liveFindReasoning: ReasoningEffort; liveAnswerModel: string; liveAnswerReasoning: ReasoningEffort};

export function normalizeEffort(value: unknown, fallback: ReasoningEffort = 'high'): ReasoningEffort {
  return REASONING_EFFORTS.includes(value as ReasoningEffort) ? value as ReasoningEffort : fallback;
}
function model(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim() : ASTRA_MODEL;
}

/** Upgrade only the old stock configuration; don't reset a later manual choice. */
export function migrateBackendProfiles(data: unknown): BackendSettings {
  const raw = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const legacy = !Object.prototype.hasOwnProperty.call(raw, 'liveFindReasoning');
  const existing = model(raw.liveBackendModel);
  const customLegacy = legacy && existing !== PREVIOUS_DEFAULT && existing !== ASTRA_MODEL;
  return {
    liveBackendModel: legacy && existing === PREVIOUS_DEFAULT ? ASTRA_MODEL : existing,
    liveFindReasoning: normalizeEffort(raw.liveFindReasoning, customLegacy ? 'default' : 'high'),
    liveAnswerModel: model(raw.liveAnswerModel),
    liveAnswerReasoning: normalizeEffort(raw.liveAnswerReasoning),
  };
}

export function getChatBackend(settings: Partial<BackendSettings>, mode: 'find' | 'answer') {
  const answer = mode === 'answer';
  return { model: model(answer ? settings.liveAnswerModel : settings.liveBackendModel),
    effort: normalizeEffort(answer ? settings.liveAnswerReasoning : settings.liveFindReasoning) };
}

export function effortLabel(effort: ReasoningEffort): string {
  return effort === 'default' ? 'Model default' : effort === 'xhigh' ? 'Extra high' : effort === 'max' ? 'Maximum'
    : effort[0].toUpperCase() + effort.slice(1);
}
