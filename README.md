## Quick folder browsing beside Bookmarks — 0.1.38

The folder-with-magnifier button directly after **Bookmarks** opens the current file’s folder from the visible Duo toolbar. It works in both the Shortcuts and Folders views. The Note buttons and mobile keyboard toolbar shortcuts are unchanged.

## Current-file folder button above the keyboard — 0.1.37

On mobile, the first run of this update adds **Browse Current File’s Folder** as the third item in Obsidian’s editing toolbar, without removing other buttons. It also stays in **Shortcuts → Note buttons**. You can reorder or remove it later in Obsidian’s mobile toolbar settings. If your app version does not expose the toolbar configuration to the plugin, add the same command manually there.

## Browse the current file’s folder — 0.1.36

Under **Note buttons**, choose **Browse Current File’s Folder**. The window starts in the parent folder of the file open in Obsidian, not the last folder selected in Duo. Open a nearby file, enter a subfolder, go up one level, or use Back and Forward to retrace your browsing. The window does not change Duo’s selected folder or require the separate Folder Navigator plugin.

## Current file shortcuts and sorting icons — 0.1.34

**Copy Current File Path** copies the open file’s vault-relative path. **Copy Current File’s Folder Path** copies just its parent folder. These, Copy Page Text, Refresh Note Properties, and Quick Format no longer use an old highlight in the sidebar. When no file is open, the shortcuts do not guess. The sort shortcuts use Obsidian’s registered icon names, and the Close Pane shortcut has an X. On mobile, the desktop-only Follow action is replaced by a shortcut to reveal the current file.

## Astra High for both Talk to Vault modes — 0.1.31

**Find files** and **Answer with sources** default to GPT-6.3 Astra with High reasoning. In **Settings → FJG File Focus Duo**, each mode has a separate **model** and **reasoning effort** setting. The former stock Terra setting upgrades automatically; deliberate custom settings are kept. Changing a profile takes effect when you start the next conversation. GPT-Live-1 still handles speech. Higher effort can take longer and use more API tokens; the selected model must be available to your API project.

## Recover from an unavailable chat side pane — 0.1.30

If Obsidian cannot place the mobile side pane during launch, the same chat opens in its standard sheet instead of leaving a partial launch. The left-sidebar and right-result layout still takes precedence when safe, and another launch is not blocked by a failed initialization. Nothing connects or turns on the microphone until Start or Send.

## Keep chat on the left when the sidebar is pinned — 0.1.29

On a wide mobile layout where the left drawer and right reading pane are already side by side, Talk to Vault uses that left column without unpinning it. Search results and citations you tap open in the right workspace. **Hide Chat** or Close restores the original left drawer; hiding also keeps your conversation and draft. Compact layouts still use the chat sheet when there is not room for both.

## Answer with sources — 0.1.28

- Choose **Find files** (the default) for the existing search, file opening, and explicit edits, or **Answer with sources** for read-only answers without opening files automatically.
- The answer panel links to the exact notes and shows quotes from the text read for that question. It reports insufficient evidence instead of publishing an unsupported answer. Binary attachments can be found by filename, not read as answer sources.
- The choice applies to voice and typed messages. End the active conversation to switch modes. Vault Control Center uses these same controls when it opens the Duo chat. The existing OpenAI key, data disclosure, and explicit Start/Send requirement do not change.

## Talk to Vault typing on iPhone Duo — 0.1.27

- The mobile chat uses the Objective Manager-style Hide / message / Send row beneath a scrollable conversation.
- The standalone sheet follows the visible screen when the keyboard opens. Where the workspace fits a split, chat remains beside the native note or objective.
- Hiding typing, minimizing chat, or changing layouts retains an unsent draft.

## Folder Navigator beside Home — 0.1.24

Open Folder Navigator directly beside Home in the Duo toolbar, or choose it from Shortcuts / All File Focus buttons. It uses the FJG Note Navigator Toolbar command. Folded layouts keep both buttons on the same row with at least 44px touch targets.

## Show real HTML in folder browsing — 0.1.21

Duo's folder file list and file-name search show `.html` and `.htm` files only when their contents look like an HTML page. Plain text and fenced code examples renamed to HTML no longer appear in those lists. Ordinary text and Markdown files, existing bookmarks, and direct opens are unchanged. Files are not moved or deleted.

Checks run only for current candidates and refresh after a save. They read locally, cache only the yes/no result, and skip HTML larger than 8 MiB to keep the mobile browser responsive. Large files remain available through Obsidian's own file browser.

## Open Talk to Vault side by side — 0.1.20

On a wide mobile workspace, **Talk to Vault** opens on the left beside the note already on the right (or the empty workspace) before you send a message. The first selected result opens in the same native note area without replacing the chat, draft, or live session. An overlay drawer can close and let the chat dock after its animation. A pinned drawer keeps its setting and the single-pane Chat/Note controls remain available when the actual workspace is too narrow.

Automated checks cover a wide active note, an empty wide workspace, a translated drawer, a wide window with a narrower note area, and opening a first result while docked. Physical iPhone behavior is not verified.

## Wide mobile Talk to Vault and typed turns — 0.1.19

Typed turns prepare silent audio from the Send gesture before reading the saved key. Typed tool responses with an omitted delegation ID are routed using their own explicit response ID. Typing still does not activate the microphone.

After opening a note on a wide mobile workspace, the same chat stays on the left while the real Obsidian note stays on the right. Narrow workspaces use **Show Chat** and **Show Note** without losing the draft, transcript, or live session. The restore control yields to Obsidian's note menu. No native editor is duplicated and desktop layout is unchanged.

Automated checks use synthetic notes, keyboard geometry, audio and protocol responses. Physical iPhone and live service behavior still need verification.

## Mobile Talk to Vault — 0.1.18

On mobile, **Talk to Vault** follows the space actually available to Obsidian. On narrow panes it fills the width. The composer stays at the bottom of the visible area when the keyboard appears, and the search results replace the chat body until you choose a note or go **Back to Chat**.

Opening a note from the assistant or search results reveals the document and minimizes the chat without ending the conversation or changing the microphone. Tap **Show Chat** to see the same conversation, or use the adjacent mute button when the microphone is on. **Show Note** or **Minimize** returns to the document. **End conversation** and Close still stop the session. Desktop keeps its existing dialogs.

Validation uses synthetic notes, audio transport and keyboard geometry. Physical iPhone and real-time playback are not yet verified.

## Type into the voice conversation — 0.1.12

Open **Talk to your vault**, choose **Type a message**, and send the same request you would say. Typed turns use the existing GPT-Live conversation, configured backend model, full vault tools and spoken replies. Search, note reading, capture, explicitly requested edits and opening results retain the same safeguards and context as voice. Enter sends, Shift+Enter adds a line, and the Send button waits while backend work and tool continuations finish.

Starting with text creates a silent audio track without requesting or recording the microphone. **Turn on microphone** is a separate explicit action that keeps the same conversation. Typing in an already active voice conversation also keeps that conversation. Opening the dialog or revealing the input does not access the key or call the API. Sending uses the existing key source and carries the same OpenAI data-sharing and charge disclosure. End/Close stops the session and generated audio resources.

Validation: `npm run typecheck`, `npm test`, `npm run test:voice`, `npm run test:text`, and `npm run build`. Tests cover the supported Live typed-input protocol, full tool/model parity, duplicate-submit blocking through tool continuations, silent startup, microphone opt-in and denial, follow-ups, end/restart, and 320/390/768/1200px synthetic browser layouts. No paid API, real microphone or private vault data was used for these tests. Real device audio playback and account/model access still need user verification. Protocol reference: https://developers.openai.com/api/docs/guides/live-delegation#accept-typed-input .

## Toolbar Omnisearch — 0.1.11

The top-row magnifying-glass button now opens Omnisearch’s vault search from Folders, Shortcuts, Recent and Bookmarks without changing the current view or folder. Its tooltip and accessibility label are **Open Omnisearch**. If Omnisearch is unavailable, the button explains how to enable it rather than falling back to a different search.

The separate **Search files by name or tag** action remains in All File Focus buttons, and the Shortcuts **Find a button** filter is unchanged.

Validation: `npm run typecheck`, `npm test`, `npm run build`, `npm run test:browser:build`, and `node tests/browser/omnisearch-toolbar.cjs`. Synthetic UI tests cover enabled, missing, refused and throwing commands, repeated open/dismiss, and view/filter preservation at phone and desktop widths. Physical-phone verification remains separate.

## Layout and voice startup — 0.1.10

The mobile Shortcuts header is now one compact context row with a **Find a button** toggle. Search and the selected folder remain available; the repeated explanatory paragraph is omitted from the sidebar. Shortcut buttons use two columns when the pane is wide enough. Vault Control Center and FJG Objective Manager are now in the upper toolbar, using their existing commands. All eight toolbar controls keep 44px touch targets and wrap within narrow panes.

Voice backend lifecycle events arriving during mobile microphone warm-up are queued in order and processed once readiness is established. Ending, closing, failing or timing out discards queued work. No vault action executes before readiness or after the conversation stops. A bounded queue fails clearly rather than growing indefinitely.

A separate microphone status distinguishes local sound detection, quiet input, unavailable input-level reporting, mute and recognized speech. It reads numeric WebRTC statistics locally; it does not record audio or save/transmit diagnostic data. “Ready” still means the audio connection is prepared; recognized speech is confirmed separately. This startup fix does not establish the cause of every phone microphone or transcription failure.

Non-billable checks include `npm run typecheck`, `npm test`, `npm run test:voice`, `npm run build`, and `node tests/browser/compact-toolbar.cjs`. Set `DUO_BASELINE` to a 0.1.9 fixture folder to compare visible actions. Phone speech recognition, reply audio and a real vault-search conversation still need device verification; no live API test was run for this update.

## Talk to Vault — 0.1.9

The adaptive toolbar now includes **Talk to Vault** beside Bookmarks and More. Opening it leaves the microphone off. The Start button names the key source and authorizes that conversation: microphone audio, vault name, selected paths and relevant note excerpts are sent to OpenAI; clear requested edits save immediately and API charges may apply.

Duo first uses its own configured key. If that is blank, the explicit **Use Objective Manager key and start** button reads Objective Manager’s saved key for that conversation. Duo does not copy it into its settings or invoke Objective Manager’s key recovery/persistence methods. This does not configure a new key or grant automatic access on modal open.

Connection failures now distinguish authentication, model/configuration and quota errors using fixed messages without displaying provider response bodies. Backend `response.failed` events terminate the session and show the error instead of silently leaving an unusable conversation active. The GPT-Live session endpoint and protocol remain unchanged.

Validation commands: `npm run typecheck`, `npm test`, `npm run test:voice`, `npm run build`, and (with the synthetic browser fixture running) `node tests/browser/voice-toolbar.cjs`. Synthetic tests use dummy keys and notes; they do not verify live account/model access or physical-device audio. The standard `fjg-file-focus` plugin is outside this update.

# FJG File Focus Duo

Version 0.1.5. Private repository: https://github.com/jajuangarrett-ctrl/fjg-file-focus-duo. Independent Obsidian plugin derived from Franklin Garrett’s FJG File Focus 0.3.7 (9e4c09e), itself based on ozntel/file-tree-alternative. The inherited package declares MIT licensing; upstream attribution remains applicable.

Duo uses its own plugin identity, settings and UI. It adapts to panel width: one-column navigation below 560 CSS pixels and folder/file columns above it. Touch targets are at least 44px. File names default to 14px.

On mobile, the left panel opens to a searchable **Shortcuts** grid containing the original toolbar actions. **Folders** returns to the navigator; the choice is remembered on that device. Vault Control Center 0.3.22 selections update the folder context for shortcuts. Desktop keeps the existing navigator.

Tap ⋯ for the searchable **All File Focus buttons** panel, including Folder Navigator and the original folder/note actions. Back returns to the parent; hold it to return to the vault root. Root files remain available through Show vault-root files. The Include Files From Subfolders setting controls whether folder lists also include descendants. TXT files remain supported. A one-time visibility-only import can use the original plugin’s filters; it does not copy credentials.

## Build

Use a Node version supporting the built-in TypeScript test runner (Node 24 or compatible):

```sh
npm install
npm run typecheck
npm test
npm run build
```

The build writes the three portable runtime files and SHA-256 checksums in dist/ and refreshes main.js and SHA256SUMS.json at the repository root. It does not install them into a vault. To install manually, copy main.js, manifest.json and styles.css into the vault’s .obsidian/plugins/fjg-file-focus-duo/ folder and enable the plugin.

For synthetic browser checks, run npm run test:browser:build, serve this folder on localhost port 8847, then run npm run test:browser and node tests/browser/buttons.cjs, and node tests/browser/shortcuts.cjs. For the companion layout check, set VCC_CSS to Vault Control Center styles.css and run node tests/browser/vcc-layout.cjs. Set DUO_BROWSER_BIN to a local Chromium executable.

Browser tests cover the four measured panel sizes, toolbar/button access, filtering, touch menus, resizing and reveal behavior. These are not comprehensive physical-phone acceptance results. Companion integrations require the relevant plugins; unsupported actions show notices. See FEATURE-COVERAGE.md for retained functionality.

The inherited voice API-key setting stores its value in the plugin’s data.json. Never include that file in source control. No credentials, vault contents or device diagnostics are included in this source package.

## Saved runtime

The repository root includes main.js, manifest.json, styles.css, versions.json and SHA256SUMS.json. These runtime files match the installed 0.1.5 build. This source backup does not itself create a GitHub release for BRAT.

## Automatic GitHub backup

The always-on Mac checks this connected checkout every 60 seconds and automatically commits and pushes changes on main to the private origin repository. Source changes are saved automatically; run npm run build when updating the installable runtime. Use this connected checkout for future work, not the outer development/archive workspace. The job skips detached/non-main branches and repositories behind GitHub with local changes, and does not force-push. It needs the Mac awake, the external SSD available, and network/GitHub authentication working.

Settings, credential files, node_modules, logs and local release archives are ignored. Automatic pushes do not create GitHub tags or releases, install updates into Obsidian, or configure BRAT.

### 0.1.13 — Touch-friendly folder navigation
- Folder icons are larger and recognizable even when the folder has no subfolders. The folder icon, name and remaining row space open the folder; the separate chevron expands/collapses its children.
- Single tap/click opens after a short 280 ms gesture window. Double tap/click goes up from the **current folder**, without first opening the tapped child; at vault root it does nothing. The visible breadcrumb/back control is retained (including its existing close-pane behavior at root).
- Keyboard Enter/Space opens immediately; ArrowLeft goes up. Screen-reader activation remains immediate. Long-press menus and drag/drop remain available.
- Search (Omnisearch), New note and Talk to Vault lead the toolbar. Larger glyphs fit the existing 44 px rows/targets, without extra row padding. Wider panes retain side-by-side folders/files; narrower panes use drill-down. Width is measured, not inferred from a phone model.
- Validation: typecheck, unit tests, production build and actual React Chromium touch fixtures at 264/390/560/867 px. Physical iPhone/Obsidian acceptance remains to be checked after updating through BRAT. This release does not change vault files, secrets or the original File Focus plugin.

Focused browser regression: run `npm run test:browser:build`, serve this repository on localhost port 8847, then `node tests/browser/folder-touch.cjs` (set `DUO_BROWSER_BIN` if needed).

### 0.1.14 — Recent and Bookmarks launcher
- The clock and bookmark toolbar buttons open the same searchable Launcher in Recent Notes or Bookmarks respectively. Switch tabs inside the launcher, or dismiss it to return to the same folder.
- Compact phone panes use larger toolbar and folder glyphs and at least 44 px targets. Narrow panes lay out the eight toolbar controls in two even rows instead of leaving an isolated overflow button.
- Touch coverage uses the React browser fixtures at folded and wider pane widths. No physical iPhone or vault installation is part of this release.

### Silent Talk to Vault

Choose **Type a message** and switch **Speak replies** off to read replies without audio. The preference is shared with the other FJG Talk to Vault panels on this device. Typed sessions leave the microphone off unless you turn it on. On desktop, chat stays on the left and opened results appear on the right.

## Compact Talk to Vault controls

In Talk to Vault, use **Hide controls** to free chat space without ending the session or hiding the composer. **Show controls** brings back microphone, speech and session actions. **Copy answer** copies the displayed answer with numbered source names and quotes, without opening the sources.

### Browse the containing folder from Talk to Vault

Shift-click any result, source, or citation to open that file’s containing folder in FJG Note Navigator Toolbar’s Folder Navigator. Click or tap **Browse folder** beside the result or source on desktop or mobile. Normal clicks still open the item, and choosing a file inside Folder Navigator opens it beside the chat. Requires the updated FJG Note Navigator Toolbar.

### Talk to Folder (0.1.43)

Vault Control Center can open this same chat panel with a fixed, read-only folder scope. Find files and Answer with sources both include subfolders; the panel never falls back to a vault-wide search. It uses the same saved OpenAI connection and models as Talk to Vault.

### Talk to Vault in the native right sidebar (0.1.44)

Open Obsidian’s right sidebar and choose **Talk to Vault** in the native tab selector, or run **Talk to Vault (right sidebar)** from the command palette. This is a separate chat from the original Talk to Your Vault split/modal. It defaults to Answer with sources and a visible text composer, retains the transcript, answers and matches when the drawer is hidden, and does not start an API session or microphone until you explicitly start or send. Find mode presents matching files in the sidebar instead of automatically navigating away. Tap a source to open it, including inside the current Vault Control Center preview. The current-note label follows the workspace; **Use current note** updates an ongoing conversation. Existing model profiles, key resolution and spoken-reply preference are reused. End conversation when finished using the persistent button in the sidebar header (0.1.45+); hiding the sidebar is not the same as ending an active session. The header shows when the session has ended, and the transcript remains visible.
