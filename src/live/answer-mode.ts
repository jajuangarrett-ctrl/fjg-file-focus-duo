import { addResultFolderButton, handleResultFolderGesture, type BrowseResultFolder } from './result-folder';
import { mountCopyAnswer } from "./chat-controls";
import type { VaultAnswer, VaultChatMode } from "./vault-tools";

export function mountVaultChatMode(root: HTMLElement, folderScoped = false, initialMode: VaultChatMode = 'find') {
  const box = root.createDiv({cls: 'fjg-vault-chat-mode'});
  const buttons = box.createDiv({cls: 'fjg-vault-chat-mode-buttons', attr: {role:'group', 'aria-label':folderScoped ? 'Talk to Folder mode' : 'Talk to Vault mode'}});
  let mode: VaultChatMode = initialMode;
  const find = buttons.createEl('button', {text:'Find files', attr:{type:'button','data-ignore-swipe':''}});
  const answer = buttons.createEl('button', {text:'Answer with sources', attr:{type:'button','data-ignore-swipe':''}});
  const help = box.createEl('p', {cls:'fjg-vault-chat-mode-help'});
  const sync = () => {
    find.setAttribute('aria-pressed', String(mode === 'find'));
    answer.setAttribute('aria-pressed', String(mode === 'answer'));
    help.setText(find.disabled
      ? 'End the conversation to switch modes.'
      : mode === 'answer' ? 'Read-only answers from text notes. Sources open only when you tap them.'
      : folderScoped ? 'Find and open matching files in this folder. No edits are made.' : 'Find and open matching notes. Your usual vault actions stay available.');
  };
  find.addEventListener('click', () => { mode = 'find'; sync(); });
  answer.addEventListener('click', () => { mode = 'answer'; sync(); });
  sync();
  return { get mode() { return mode; }, lock(value: boolean) { find.disabled = answer.disabled = value; sync(); } };
}

export function appendVaultAnswer(parent: HTMLElement, result: VaultAnswer, open: (path: string) => Promise<unknown>, onError: () => void, browse: BrowseResultFolder): void {
  const card = parent.createEl('section', {cls:'fjg-vault-answer-card'});
  const head = card.createDiv({cls:'fjg-chat-answer-heading'});
  head.createEl('h3', {text: result.status === 'supported' ? 'Answer from your vault' : 'Not enough evidence'});
  if (result.answer.trim()) mountCopyAnswer(head, result.answer, result.sources.map(({path,quote}) => ({label:path,quote})));
  card.createEl('p', {cls:'fjg-vault-answer-text',text:result.answer});
  if (!result.sources.length) return;
  const list = card.createEl('ol', {cls:'fjg-vault-answer-sources',attr:{'aria-label':'Sources'}});
  for (const source of result.sources) {
    const item = list.createEl('li');
    const button = item.createEl('button', {text:source.path.split('/').pop() || source.path,
      attr:{type:'button',title:`${source.path} · Shift-click to browse folder`,'aria-label':`Open source ${source.path}`,'data-ignore-swipe':''}});
    button.addEventListener('click', (event) => {
      if (!handleResultFolderGesture(event, source.path, browse)) void open(source.path).catch(onError);
    });
    addResultFolderButton(item, source.path, browse);
    item.createEl('blockquote', {text:source.quote});
  }
}
