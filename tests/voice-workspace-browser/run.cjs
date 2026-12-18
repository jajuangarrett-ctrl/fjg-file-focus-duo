const { chromium } = require('playwright-core');
const { buildSync } = require('esbuild');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'file-focus-voice-browser-'));
async function main() {
  const chrome = process.env.FJG_BROWSER_BIN || '/Volumes/Extreme SSD/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  buildSync({
    entryPoints: ['tests/voice-workspace-browser/fixture.ts'], bundle: true, outfile: path.join(scratch, 'app.js'),
    platform: 'browser', format: 'iife', define: { 'process.env.NODE_ENV': '"production"' },
    alias: { obsidian: path.resolve('tests/voice-workspace-browser/obsidian.ts') },
    tsconfig: 'tsconfig.json',
  });
  fs.copyFileSync('styles.css', path.join(scratch, 'styles.css'));
  fs.writeFileSync(path.join(scratch, 'index.html'), `<!DOCTYPE html><meta charset=utf-8>
    <style>body{font:16px system-ui} #workspace{display:flex; height:650px} section{border:1px solid #ccc;flex:1;min-width:0;overflow:auto}.sidebar{flex:0 0 120px} .fjg-vault-live-pane{min-height:0}</style>
    <link rel="stylesheet" href="styles.css">
    <button id="sidebar-launch">Sidebar talk button</button><button id="command-launch">Command palette</button>
    <div id="workspace"></div><script src="app.js"></script>`);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(scratch, 'index.html')).href);
    const state = () => page.evaluate(() => window.voiceFixture.state());
    await page.getByRole('button', { name: 'Sidebar talk button' }).click();
    const pane = page.locator('.fjg-vault-live-pane');
    try { await pane.waitFor({timeout:5000}); } catch(error) { throw new Error(JSON.stringify({errors, state:await state().catch(()=>null)}),{cause:error}); }
    const original = page.getByText('Native note: Original.md', { exact: true });
    assert.ok((await pane.boundingBox()).x < (await original.boundingBox()).x);
    const speak = pane.getByRole('button', { name: 'Speak replies: On' });
    await speak.click();
    assert.equal(await pane.getByRole('button', { name: 'Speak replies: Off' }).getAttribute('aria-pressed'), 'false');
    assert.equal(await pane.locator('audio').evaluate(el => el.muted && el.defaultMuted && !el.controls), true);
    await pane.getByRole('button', { name: 'Type a message' }).click();
    const draft = pane.getByRole('textbox', { name: 'Message to your vault assistant' });
    await draft.fill('Draft survives result navigation');
    await page.evaluate(() => window.voiceFixture.showResults());
    await page.getByRole('button', { name: 'Command palette' }).click();
    assert.equal(await pane.count(), 1); assert.equal((await state()).launches, 1);
    assert.equal((await state()).popups, 0);
    await page.getByRole('link', { name: 'Open A.md', exact: true }).click();
    await page.getByText('Native note: A.md', { exact: true }).waitFor();
    assert.equal(await draft.inputValue(), 'Draft survives result navigation');
    assert.equal(await pane.locator('audio').evaluate(el => el.muted), true);
    const a = (await state()).rightTabs.find(tab => tab.path === 'A.md');
    await page.getByRole('link', { name: 'Open B.md', exact: true }).click();
    await page.getByText('Native note: B.md', { exact: true }).waitFor();
    assert.equal((await state()).rightTabs.find(tab => tab.path === 'B.md').id, a.id);
    assert.equal(await pane.locator('[aria-current="true"]').getAttribute('data-href'), 'B.md');

    await page.evaluate(() => window.voiceFixture.hold('A.md'));
    await page.getByRole('link', { name: 'Open A.md', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Opening A.md' }).waitFor();
    await page.getByRole('link', { name: 'Open B.md', exact: true }).click();
    await page.getByRole('link', { name: 'Open A.md', exact: true }).click();
    await page.evaluate(() => window.voiceFixture.release());
    await page.getByText('Opened A.md in the note pane.', { exact: true }).waitFor();
    const raced = await state();
    assert.equal(raced.right, 'A.md');
    assert.deepEqual(raced.selectedPaths, ['A.md', 'B.md', 'A.md']);
    assert.deepEqual(raced.requests, ['A.md', 'B.md', 'A.md', 'A.md']);
    await page.getByRole('link', { name: 'Open Unsupported.bin', exact: true }).click();
    await page.getByText('There is no Obsidian view for this file type in the note pane.').waitFor();
    assert.equal((await state()).right, 'A.md');

    await page.getByRole('button', { name: 'Close chat' }).click();
    await pane.waitFor({ state: 'detached' });
    const closed = await state();
    assert.equal(closed.ends, 1);
    assert.deepEqual(closed.rightTabs.map(tab => tab.path), ['Original.md', 'Pinned.md', 'A.md']);
    assert.equal(closed.rightTabs.find(tab => tab.path === 'Pinned.md').pinned, true);
    await page.getByRole('button', { name: 'Command palette' }).click();
    await pane.waitFor();
    await page.evaluate(() => window.voiceFixture.showResults());
    await page.evaluate(() => window.voiceFixture.showResults(true));
    const objectiveLink = page.getByRole('link', { name: 'Open Objectives/Review - Objective.md', exact: true });
    await objectiveLink.click({ modifiers: ['Shift'] });
    assert.deepEqual((await state()).browsed, ['Objectives/Review - Objective.md']);
    assert.equal((await state()).right, 'A.md');
    await page.evaluate(() => window.voiceFixture.showAnswer('Notes/Review - Objective.md'));
    const citation = pane.locator('.fjg-vault-answer-sources').getByRole('button', { name: 'Open source Notes/Review - Objective.md' });
    await citation.click({ modifiers: ['Shift'] });
    const source = pane.locator('.fjg-vault-live-sources').getByRole('button', { name: 'Open source Notes/Review - Objective.md' });
    await source.click({ modifiers: ['Shift'] });
    assert.deepEqual((await state()).browsed, ['Objectives/Review - Objective.md', 'Notes/Review - Objective.md', 'Notes/Review - Objective.md']);
    await pane.locator('.fjg-vault-search-list').getByRole('button', { name: 'Browse folder for Objectives/Review - Objective.md', exact: true }).click();
    assert.equal((await state()).browsed.at(-1), 'Objectives/Review - Objective.md');
    await pane.locator('.fjg-vault-answer-sources').getByRole('button', { name: 'Browse folder for Notes/Review - Objective.md', exact: true }).click();
    assert.equal((await state()).browsed.at(-1), 'Notes/Review - Objective.md');
    assert.equal((await state()).right, 'A.md');
    await page.evaluate(() => window.voiceFixture.chooseFromFolder('Notes/Review - Objective.md'));
    await page.getByText('Native note: Notes/Review - Objective.md', { exact: true }).waitFor();
    await objectiveLink.click();
    const card = page.getByText('Objective card: Review', { exact: true });
    await card.waitFor();
    assert.ok((await pane.boundingBox()).x < (await card.boundingBox()).x);
    await page.getByText('Opened the objective card.', { exact: true }).waitFor();
    assert.ok(!(await state()).requests.includes('Objectives/Review - Objective.md'));
    await page.getByRole('link', { name: 'Open Notes/Review - Objective.md', exact: true }).click();
    await page.getByText('Native note: Notes/Review - Objective.md', { exact: true }).waitFor();
    await page.evaluate(() => window.voiceFixture.disableObjectiveManager());
    await objectiveLink.click();
    await page.getByText('Native note: Objectives/Review - Objective.md', { exact: true }).waitFor();
    await page.evaluate(() => window.voiceFixture.unplug());
    await pane.waitFor({ state: 'detached' });
    assert.equal((await state()).ends, 2);
    assert.equal((await state()).disposes, 1);
    await page.evaluate(() => window.voiceFixture.showMobileFolderButton());
    const mobile = page.locator('#mobile-results');
    await mobile.getByRole('button', { name: 'Browse folder for Unsupported.bin' }).click();
    assert.equal((await state()).browsed.at(-1), 'Unsupported.bin');
    await page.evaluate(() => window.voiceFixture.disableNavigator());
    await mobile.getByRole('link', { name: 'Open Unsupported.bin' }).click({ modifiers: ['Shift'] });
    assert.ok((await state()).notices.some(text => text.includes('Enable or update')));
    assert.ok(!(await state()).selectedPaths.includes('Unsupported.bin'));
    assert.deepEqual(errors, []);
    console.log('PASS: same-workspace desktop launch from sidebar/command, inline results, A→B same native tab, rapid A→B→A, unsupported file, close/unload, preservation of original/pinned tabs, Shift-click results and citations, exact folder opener, and mobile folder button.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(scratch, { recursive: true, force: true }));
