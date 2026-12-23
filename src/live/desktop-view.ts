import { addResultFolderButton, handleResultFolderGesture, resultFolderBrowser } from './result-folder';
import { folderContains, openHostedVoiceResult, voiceNoteContext, voicePanelTitle, type VoiceSelection } from './result-destination';
import { mountChatControls } from "./chat-controls";
import { getChatBackend } from "./backend-profile";
import { appendVaultAnswer, mountVaultChatMode } from "./answer-mode";
import { mountSpokenReplies } from "./spoken-replies";
import { objectiveCardFor, type OpenedVaultResult } from './objective-card';
import { ItemView, Modal, TFile, type App, type WorkspaceLeaf } from 'obsidian';
import type FileTreeAlternativePlugin from '../main';
import { VaultLiveSession, type LiveState } from './session';
import { VaultLiveTools, type VaultPort, type VaultSearchRequest, type VaultSearchResult } from './vault-tools';
import { VaultSearchResultsList, VaultSearchResultsModal } from './desktop-search-results';
import { DesktopVoiceNotePane, hasDesktopVoiceFileView, SupersededVoiceNavigation, UnsupportedVoiceNote, VAULT_VOICE_VIEW_TYPE } from './desktop-workspace';

export class VaultVoicePanel {
  private session?: VaultLiveSession;
  private closed = false;
  private muted = false;
  private status!: HTMLElement;
  private coverage!: HTMLElement;
  private transcript!: HTMLElement;
  private chatMode!: ReturnType<typeof mountVaultChatMode>;
  private answers!: HTMLElement;
  private saved!: HTMLElement;
  private sources!: HTMLElement;
  private stopSpokenReplies?: () => void;
  private pendingText = '';
  private backendBusy = false;
  private textInput!: HTMLTextAreaElement;
  private sendButton!: HTMLButtonElement;
  private audio!: HTMLAudioElement;
  private startButton!: HTMLButtonElement;
  private muteButton!: HTMLButtonElement;
  private endButton!: HTMLButtonElement;
  private expandButton!: HTMLButtonElement;
  private sourcePaths = new Set<string>();
  private resultsModal?: VaultSearchResultsModal;
  private inlineResults?: VaultSearchResultsList;
  private resultsHost?: HTMLElement;
  private lastSpeaker = '';
  private lastText?: HTMLElement;
  constructor(private app: App, private plugin: FileTreeAlternativePlugin,
    private voiceSelection: VoiceSelection,
    private openNote: (file: TFile) => Promise<OpenedVaultResult>,
    private collapse?: (compact: boolean) => void,
    private sidebar?: { currentContext: () => VoiceSelection }) {}

  private contextLabel?: HTMLElement;
  private sidebarRoot?: HTMLElement;
  private sidebarHeader?: HTMLElement;
  private sidebarStatus?: HTMLElement;
  private revealSidebarResult(el: HTMLElement): void {
    const root = this.sidebarRoot;
    if (!root || !root.isConnected || !root.getBoundingClientRect().height || root.ownerDocument.activeElement === this.textInput) return;
    const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top;
    const headerHeight = this.sidebarHeader?.getBoundingClientRect().height ?? 0;
    if (top < headerHeight || top + el.getBoundingClientRect().height > root.clientHeight - 100) root.scrollTop += top - headerHeight - 12;
  }
  refreshContextLabel(): void {
    if (!this.sidebar) return;
    const current = this.sidebar.currentContext();
    this.contextLabel?.setText(current.note ? 'Current note: ' + current.note : current.folder ? 'Current folder: ' + current.folder : 'Context: Entire vault');
  }
  private updateContext(notifySession = false): void {
    if (!this.sidebar) return;
    const current = this.sidebar.currentContext();
    const changed = current.note !== this.voiceSelection.note || current.folder !== this.voiceSelection.folder;
    this.voiceSelection.note = current.note; this.voiceSelection.folder = current.folder;
    this.contextLabel?.setText(current.note ? 'Current note: ' + current.note : current.folder ? 'Current folder: ' + current.folder : 'Context: Entire vault');
    if (notifySession && changed && this.session?.active) this.session.currentNote(current.note, current.folder);
  }

  mount(root: HTMLElement): void {
    if (this.sidebar) {
      this.sidebarRoot = root;
      this.sidebarHeader = root.createDiv({ cls: 'fjg-vault-sidebar-session-header' });
      const heading = this.sidebarHeader.createDiv({cls: 'fjg-vault-sidebar-session-heading'});
      heading.createEl('h2', { text: 'Talk to Vault' });
      this.sidebarStatus = heading.createEl('span', { cls: 'fjg-vault-sidebar-session-status', text: 'Not connected', attr: {role: 'status', 'aria-live': 'polite'} });
      const context = root.createDiv({ cls: 'fjg-vault-sidebar-context' });
      this.contextLabel = context.createEl('p', { cls: 'fjg-vault-live-caption' });
      context.createEl('button', { text: 'Use current note', attr: { type: 'button' } }).addEventListener('click', () => this.updateContext(true));
      this.updateContext();
    }
    if (this.voiceSelection.folderScope) root.createEl('p', { cls: 'fjg-vault-live-caption', text: 'Folder: ' + this.voiceSelection.folderScope + ' · Includes subfolders · Read-only' });
    if (!this.sidebar) root.createEl('p', { cls: 'fjg-vault-live-intro', text: this.voiceSelection.folderScope ? 'Find files or ask for answers with sources from this folder.' : 'Find notes, or get read-only answers with sources. Explicit edits in Find files save immediately.' });
    if (!this.sidebar) root.createEl('p', { cls: 'fjg-vault-live-caption', text: 'Starting voice or sending text shares your messages and relevant note excerpts with OpenAI. Typing keeps the microphone off unless you turn it on. API charges may apply. ' + (this.plugin.settings.liveApiKey?.trim() ? 'Uses the key saved in File Focus Duo.' : 'Uses the key saved in Objective Manager for this conversation without copying or saving it in Duo.') });
    this.chatMode = mountVaultChatMode(root, !!this.voiceSelection.folderScope, this.sidebar ? 'answer' : 'find');
    const { actions: chatActions, status, controls } = mountChatControls(root, 'fjg-vault-live-status', "fjg-vault-live-controls", this.sidebar ? 'Microphone off' : 'Microphone off — press Start conversation', !!this.sidebar);
    this.status = status;
    this.coverage = root.createEl('p', { cls: 'fjg-vault-live-coverage', attr: { role: 'status' } });
    this.startButton = controls.createEl('button', { text: 'Start conversation', cls: 'mod-cta' });
    this.startButton.addEventListener('click', () => void this.start());
    this.muteButton = controls.createEl('button', { text: 'Mute microphone', attr: { 'aria-pressed': 'false' } });
    this.muteButton.disabled = true;
    this.muteButton.addEventListener('click', () => {
      if (this.session?.isTextOnly) { void this.session.enableMicrophone(); return; }
      this.muted = !this.muted; this.session?.mute(this.muted);
      this.muteButton.setText(this.muted ? 'Unmute microphone' : 'Mute microphone');
      this.muteButton.setAttribute('aria-pressed', String(this.muted));
      this.status.setText(this.muted ? 'Microphone muted' : 'Ready — start speaking');
    });
    this.endButton = (this.sidebarHeader ?? controls).createEl('button', { text: 'End conversation', cls: this.sidebarHeader ? 'fjg-vault-sidebar-end' : '', attr: {type: 'button'} });
    this.endButton.disabled = true; this.endButton.addEventListener('click', () => this.session?.end());
    if (this.collapse) {
      this.expandButton = controls.createEl('button', { text: 'Expand conversation', cls: 'fjg-vault-live-expand' });
      this.expandButton.addEventListener('click', () => this.collapse?.(false));
    }
    this.audio = root.createEl('audio', { attr: { controls: '', autoplay: '', playsinline: '', 'aria-label': 'Assistant voice playback' } });
    this.stopSpokenReplies = mountSpokenReplies(controls.createEl('button', { text: 'Speak replies', type: 'button' }), this.audio, true);
    const type = chatActions.createEl('button', { text: 'Type a message', type: 'button', attr: { 'aria-expanded': 'false' } });
    const composer = root.createEl('form', { cls: 'fjg-vault-live-composer' });
    composer.hidden = !this.sidebar;
    if (this.sidebar) { type.hidden = true; type.setAttribute('aria-expanded', 'true'); }
    const label = composer.createEl('label', { text: 'Message to your vault assistant' });
    this.textInput = label.createEl('textarea', { placeholder: 'Type your question or request…', attr: { 'aria-label': 'Message to your vault assistant', rows: '2', maxlength: '8000', enterkeyhint: 'send', autocapitalize: 'none' } });
    this.sendButton = composer.createEl('button', { text: 'Send message', type: 'submit', cls: 'mod-cta' });
    if (this.sidebar) {
      const bar = chatActions.parentElement;
      if (bar) root.insertBefore(composer, bar);
      const row = composer.createDiv({cls: 'fjg-vault-sidebar-compose-actions'});
      const toggle = chatActions.querySelector<HTMLButtonElement>('.fjg-chat-control-toggle');
      if (toggle) row.appendChild(toggle);
      row.appendChild(this.sendButton);
      composer.createEl('p', { cls: 'fjg-vault-sidebar-privacy', text: 'Sending uses OpenAI with relevant note excerpts; API charges may apply. Typing leaves the mic off.' });
    }
    type.addEventListener('click', () => {
      composer.hidden = !composer.hidden;
      type.setAttribute('aria-expanded', String(!composer.hidden));
      if (composer.hidden) this.textInput.blur(); else this.textInput.focus();
    });
    const submit = (event: Event) => { event.preventDefault(); void this.submitText(); };
    composer.addEventListener('submit', submit);
    this.sendButton.addEventListener('click', submit);
    this.textInput.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) submit(event);
    });
    this.transcript = root.createDiv({ cls: 'fjg-vault-live-transcript', attr: { role: 'log', 'aria-label': 'Conversation', 'aria-live': 'polite' } });
    this.transcript.createEl('p', { cls: 'fjg-vault-live-caption', text: this.voiceSelection.folderScope ? 'Try: “What decisions are documented in this folder?”' : 'Try: “Find my notes about summer planning” or “Add this thought to my meeting note.”' });
    if (!this.collapse) this.resultsHost = root.createDiv({ cls: 'fjg-vault-live-inline-results' });
    this.answers = root.createDiv({ cls: 'fjg-vault-answer-history', attr: { role: 'log', 'aria-label': 'Answers with sources' } });
    this.sources = root.createDiv({ cls: 'fjg-vault-live-sources', attr: { 'aria-label': 'Source notes' } });
    this.saved = root.createDiv({ cls: 'fjg-vault-live-saved', attr: { role: 'log', 'aria-label': 'Saved changes', 'aria-live': 'polite' } });
  }
  private file(path: string): TFile {
    const scope = this.voiceSelection.folderScope;
    if (scope && (!folderContains(scope, path) || this.voiceSelection.allowSource?.(path) === false)) throw new Error('This file is outside the selected folder.');
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) throw new Error('The note no longer exists.');
    return file;
  }
  private async submitText(): Promise<void> {
    if (this.closed || this.sendButton.disabled) return;
    const text = this.textInput.value.trim();
    if (!text) { this.status.setText('Type a message first.'); this.textInput.focus(); return; }
    this.updateContext(true);
    if (this.session?.active) this.sendText(text);
    else { this.pendingText = text; await this.start(true); }
  }
  private sendText(text: string): void {
    try {
      this.lastText = undefined;
      this.session!.sendText(text);
      if (this.textInput.value.trim() === text) this.textInput.value = '';
      if (this.sidebar) this.textInput.blur();
    } catch (error) { this.status.setText(error instanceof Error ? error.message : 'Could not send the message.'); }
  }
  private refreshSend(): void {
    const state = this.status.dataset.state;
    this.sendButton.disabled = state === 'connecting' || state === 'ending' || this.backendBusy;
  }
  async start(textOnly = false): Promise<void> {
    if (this.closed || this.startButton.disabled) return;
    this.updateContext();
    this.startButton.disabled = true; this.session?.dispose(); this.muted = false; this.backendBusy = false;
    this.inlineResults = undefined; this.resultsHost?.empty();
    this.muteButton.setText('Mute microphone'); this.muteButton.setAttribute('aria-pressed', 'false');
    this.lastSpeaker = ''; this.lastText = undefined;
    const port: VaultPort = {
      files: () => this.app.vault.getFiles().map((file) => ({ path: file.path, size: file.stat.size })),
      read: (path) => this.app.vault.read(this.file(path)),
      process: async (path, change) => {
        if (typeof this.app.vault.process !== 'function') throw new Error('Update Obsidian to use atomic note edits.');
        await this.app.vault.process(this.file(path), change);
      },
      create: async (path, content) => { await this.app.vault.create(path, content); },
      exists: (path) => !!this.app.vault.getAbstractFileByPath(path),
      open: (path) => this.showNote(path)
    };
    const mode = this.chatMode.mode;
    const backend = getChatBackend(this.plugin.settings, mode);
    let session: VaultLiveSession;
    const tools = new VaultLiveTools(port, () => !this.closed && session.active, (path, message) => {
      if (!this.closed) this.saved.createEl('p', { text: `${message}: ${path}` });
    }, (path) => this.addSource(path), (result, request) => {
      if (this.closed) return;
      this.coverage.setText(result.coverage);
      if (mode === "find") this.showResults(result, request, session, tools);
    }, mode, result => this.addAnswer(result), this.voiceSelection.folderScope
      ? { folder: this.voiceSelection.folderScope, allowSource: this.voiceSelection.allowSource } : undefined, !!this.sidebar);
    session = new VaultLiveSession(this.audio, {
      state: (state, message) => this.setState(state, message),
      busy: busy => { this.backendBusy = busy; if (!this.closed) this.refreshSend(); },
      transcript: (speaker, delta) => this.addTranscript(speaker, delta),
      newQuestion: () => tools.beginQuestion(),
      execute: (name, args) => tools.execute(name, args)
    });
    this.session = session; this.setState('connecting', textOnly ? 'Connecting for typed messages… Microphone off.' : 'Connecting… Please wait before speaking.');
    if (textOnly) session.prepareTextInput();
    try {
      const key = await this.plugin.resolveVoiceApiKey();
      if (this.closed || this.session !== session) return;
      const context = JSON.stringify({ vault: this.app.vault.getName(), local_date: new Date().toLocaleDateString('en-CA'),
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone, selected_folder: this.voiceSelection.folder,
        selected_note: voiceNoteContext(this.voiceSelection, this.sidebar ? '' : this.app.workspace.getActiveFile()?.path),
        search_scope: this.voiceSelection.folderScope ? 'Only the selected folder and its subfolders' : 'Entire vault unless the user requests a folder' });
      await session.start(key, backend.model, context, textOnly, mode, backend.effort, !!this.voiceSelection.folderScope, !!this.sidebar);
    } catch { session.dispose(); this.setState('error', 'Could not load the saved OpenAI key. Check File Focus Duo voice settings.'); }
  }
  private showResults(result: VaultSearchResult, request: VaultSearchRequest, session: VaultLiveSession, tools: VaultLiveTools): void {
    if (this.closed || this.session !== session) return;
    const choose = async (path: string) => {
      const opened = await this.showNote(path);
      if (!this.closed && this.session === session) { this.addSource(path); session.selectedNote(path); }
      return opened;
    };
    const more = async (next: VaultSearchRequest) => { await tools.execute('search_vault', JSON.stringify(next)); };
    if (this.resultsHost) {
      if (this.inlineResults) this.inlineResults.update(result, request);
      else this.inlineResults = new VaultSearchResultsList(this.resultsHost, result, request, choose, more, true, this.browseResultFolder);
      this.revealSidebarResult(this.resultsHost);
      return;
    }
    if (this.resultsModal) { this.resultsModal.update(result, request); return; }
    if (result.matches.length < 2) return;
    this.resultsModal = new VaultSearchResultsModal(this.app, result, request, choose, more, () => { this.resultsModal = undefined; }, this.browseResultFolder);
    this.resultsModal.open();
  }

  close(dispose = false): void {
    if (this.closed) return;
    this.closed = true; this.stopSpokenReplies?.(); this.resultsModal?.close(); this.session?.end();
    if (dispose) this.session?.dispose();
  }
  private setState(state: LiveState, message: string): void {
    if (this.closed) return;
    this.chatMode.lock(['connecting', 'connected', 'ending'].includes(state));
    this.status.setText(message); this.status.dataset.state = state;
    this.startButton.setText(state === "connecting" ? "Connecting…" : state === "connected" ? "Conversation active" : "Start conversation");
    this.status.setAttribute("aria-busy", String(state === "connecting"));
    this.startButton.disabled = ['connecting', 'connected', 'ending'].includes(state);
    this.muteButton.disabled = state !== 'connected'; this.endButton.disabled = !['connecting', 'connected'].includes(state);
    if (this.sidebarStatus) {
      const labels: Record<LiveState, string> = { idle: 'Not connected', connecting: 'Connecting', connected: 'Conversation active', ending: 'Ending…', ended: 'Conversation ended', error: 'Disconnected' };
      this.sidebarStatus.setText(labels[state]);
      this.sidebarStatus.dataset.state = state;
      this.endButton.setText(state === 'ending' ? 'Ending…' : 'End conversation');
    }
    this.muteButton.setText(this.session?.isTextOnly ? 'Turn on microphone' : this.muted ? 'Unmute microphone' : 'Mute microphone');
    if (state === 'connected' && this.pendingText) {
      const text = this.pendingText; this.pendingText = ''; this.sendText(text);
    }
    if (state === 'error' || state === 'ended') { this.pendingText = ''; this.backendBusy = false; }
    this.refreshSend();
  }
  private browseResultFolder = (path: string): void => {
    if (this.closed) return;
    resultFolderBrowser(this.app, async (filePath) => {
      await this.showNote(filePath);
      if (!this.closed) this.session?.selectedNote(filePath);
    })(path);
  };
  private addAnswer(result: import('./vault-tools').VaultAnswer): void {
    if (this.closed) return;
    appendVaultAnswer(this.answers, result,
      path => this.showNote(path).then(() => this.session?.selectedNote(path)),
      () => this.status.setText('The cited note could not be opened.'), this.browseResultFolder);
    while (this.answers.childElementCount > 12) this.answers.firstElementChild?.remove();
    if (this.answers.lastElementChild instanceof HTMLElement) this.revealSidebarResult(this.answers.lastElementChild);
  }
  private addSource(path: string): void {
    if (this.closed || this.sourcePaths.has(path)) return;
    this.sourcePaths.add(path);
    const button = this.sources.createEl('button', { text: path.split('/').pop() || path, attr: { title: `${path} · Shift-click to browse folder`, 'aria-label': `Open source ${path}` } });
    button.addEventListener('click', (event) => {
      if (handleResultFolderGesture(event, path, this.browseResultFolder)) return;
      void this.showNote(path)
      .then(() => { if (!this.closed) this.session?.selectedNote(path); })
      .catch((error) => { if (!this.closed && !(error instanceof SupersededVoiceNavigation)) this.status.setText('The source note could not be opened.'); });
    });
    addResultFolderButton(this.sources, path, this.browseResultFolder);
  }
  private async showNote(path: string): Promise<OpenedVaultResult> {
    if (this.closed) throw new SupersededVoiceNavigation();
    const opened = await this.openNote(this.file(path));
    if (this.closed) throw new SupersededVoiceNavigation();
    this.voiceSelection.note = path;
    return opened;
  }
  private addTranscript(speaker: string, delta: string): void {
    if (this.closed) return;
    if (!this.lastText || speaker !== this.lastSpeaker) {
      const line = this.transcript.createEl('p'); line.createEl('strong', { text: `${speaker}: ` });
      this.lastText = line.createSpan(); this.lastSpeaker = speaker;
    }
    this.lastText.appendText(delta);
    while (this.transcript.children.length > 80) this.transcript.firstElementChild?.remove();
    this.transcript.scrollTop = this.transcript.scrollHeight;
  }
}

/** Desktop is a native root ItemView, independent of the real note container. */
export class VaultVoiceView extends ItemView {
  private panel?: VaultVoicePanel;
  private notePane?: DesktopVoiceNotePane;
  private previewResult?: VoiceSelection['previewResult'];
  private selection?: VoiceSelection;
  setPreviewDestination(previewResult: VoiceSelection['previewResult']): void {
    this.previewResult = previewResult;
  }
  constructor(leaf: WorkspaceLeaf, private plugin: FileTreeAlternativePlugin, private release: (leaf: WorkspaceLeaf) => void) { super(leaf); }

  getViewType(): string { return VAULT_VOICE_VIEW_TYPE; }
  getDisplayText(): string { return this.selection ? voicePanelTitle(this.selection) : 'Talk to your vault'; }
  getIcon(): string { return 'mic'; }

  attachConversation(anchor: WorkspaceLeaf, selection: VoiceSelection): void {
    this.setPreviewDestination(selection.previewResult);
    if (this.panel && this.selection?.folderScope === selection.folderScope) return;
    if (this.panel) this.endConversation(true);
    this.selection = selection;
    this.contentEl.empty();
    this.contentEl.addClass('fjg-vault-live-pane');
    const title = this.contentEl.createDiv({ cls: 'fjg-vault-live-pane-title' });
    title.createEl('h2', { text: voicePanelTitle(selection) });
    title.createEl('button', { text: 'Close chat' }).addEventListener('click', () => this.leaf.detach());
    const notePane = this.notePane = new DesktopVoiceNotePane(this.app.workspace, this.leaf, anchor);
    this.panel = new VaultVoicePanel(this.app, this.plugin, selection, (file) => {
      if (this.previewResult) return openHostedVoiceResult(this.previewResult, file.path);
      if (!hasDesktopVoiceFileView(this.app, file)) return Promise.reject(new UnsupportedVoiceNote());
      return notePane.open(file, path => this.app.vault.getAbstractFileByPath(path) === file, () => objectiveCardFor(this.app, file));
    });
    this.panel.mount(this.contentEl);
  }

  async onOpen(): Promise<void> {
    // A restored workspace never restarts a conversation or its microphone.
    this.contentEl.createEl('p', { text: 'Run Talk to Your Vault to start a new conversation.' });
  }

  async onClose(): Promise<void> {
    this.endConversation();
    this.release(this.leaf);
  }

  shutdown(): void { this.endConversation(true); this.leaf.detach(); }

  private endConversation(dispose = false): void {
    this.notePane?.close(); this.notePane = undefined;
    this.panel?.close(dispose); this.panel = undefined;
    this.contentEl.empty();
    this.contentEl.removeClass('fjg-vault-live-pane');
  }
}
