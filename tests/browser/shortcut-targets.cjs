const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.DUO_BROWSER_BIN || '/Volumes/Extreme SSD/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const page = await browser.newPage({ viewport:{ width:390, height:448 }, hasTouch:true });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('fjgFileFocusDuo-mobile-panel','shortcuts');
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{ window.copied=text; }}});
  });
  await page.goto('http://127.0.0.1:8847/tests/browser/index.html');
  const panel = page.getByRole('region',{name:'File Focus shortcuts'});
  const run = id => panel.locator(`[data-action-id="${id}"]`).tap();
  const inspect = expression => page.evaluate(expression);
  await panel.waitFor();
  await inspect(() => {
    // Seed an old sidebar highlight before switching notes independently of this plugin.
    window.fixture.reveal('Projects/Note 0000.md');
  });
  await page.getByRole('button',{name:'Shortcuts',exact:true}).tap();
  await inspect(() => {
    window.fixture.setActiveNote('Projects/Subfolder/Child note.md');
    // Test commands against spies. Never open a paid session or modify/delete a live note.
    window.fixture.app.commands.commands = Object.fromEntries([
      'vault-control-center:open-vault-control-center','fjg-note-navigator-toolbar:open-folder-navigator',
      'fjg-task-manager:open-dashboard','agenda-capture:open-agenda-center','omnisearch:show-modal',
      'fjg-file-focus-duo:reveal-active-file','app:delete-file','file-explorer:move-file',
      'auto-title:generate-title','semantic-graph-builder:open-link-suggestions'
    ].map(id=>[id,{}]));
    window.fixture.app.commands.executeCommandById=id=>{window.command=id; return id!=='auto-title:generate-title';};
    window.fixture.app.fileManager={processFrontMatter:async(file,mutate)=>{
      const properties={}; mutate(properties); window.properties={path:file.path,properties};
    }};
    window.fixture.app.setting={open:()=>{window.settingsOpened=true;},openTabById:id=>{window.settingsTab=id;}};
    window.fixture.app.plugins.getPlugin=id=>id==='universal-use-dashboard'
      ? {openDashboard:async folder=>{window.dashboardFolder=folder.path;}}
      : id==='ai-task-tagger' ? {openFolderBatch:folder=>{window.tagFolder=folder.path;}} : null;
  });
  await run('copy-path'); assert.equal(await inspect(()=>window.copied),'Projects/Subfolder/Child note.md');
  await run('folder-path'); assert.equal(await inspect(()=>window.copied),'Projects/Subfolder');
  await run('copy-text'); assert.equal(await inspect(()=>window.lastCachedRead),'Projects/Subfolder/Child note.md');
  await inspect(()=>window.fixture.setActiveNote(null));
  await run('copy-path');
  assert.equal(await inspect(()=>window.copied),'# Fixture');
  assert.ok((await inspect(()=>window.notices)).includes('Open a file first.'));
  await inspect(()=>window.fixture.setActiveNote('Root note.md'));
  await run('folder-path'); assert.equal(await inspect(()=>window.copied),'/');
  const openAll = () => page.getByRole('button',{name:'All File Focus buttons',exact:true}).tap();
  await openAll();
  await inspect(()=>window.fixture.setActiveNote('Projects/Subfolder/Child note.md'));
  await page.locator('.duo-all-buttons [data-action-id="copy-path"]').tap();
  assert.equal(await inspect(()=>window.copied),'Projects/Subfolder/Child note.md');
  const modal = page.locator('.duo-current-folder-modal');
  const toolbar = page.getByRole('toolbar',{name:'File Focus Duo',exact:true});
  const quickBrowse = toolbar.getByRole('button',{name:'Browse Current File’s Folder',exact:true});
  await page.getByRole('button',{name:'Folders',exact:true}).tap();
  await quickBrowse.tap();
  assert.equal(await modal.locator('.duo-current-folder-path').textContent(),'Projects/Subfolder');
  await modal.getByRole('button',{name:'Open file: Child note.md'}).tap();
  await page.getByRole('button',{name:'Shortcuts',exact:true}).tap();
  await run('browse-current-folder');
  assert.equal(await modal.locator('.duo-current-folder-path').textContent(),'Projects/Subfolder');
  assert.equal(await modal.getByRole('button',{name:'Open file: Child note.md'}).getAttribute('aria-current'),'true');
  assert.ok(await modal.getByRole('button',{name:'Open file: Sibling note.md'}).isVisible());
  assert.ok(await modal.getByRole('button',{name:'Back',exact:true}).isDisabled());
  await modal.getByRole('button',{name:'Up one folder'}).tap();
  assert.equal(await modal.locator('.duo-current-folder-path').textContent(),'Projects');
  assert.equal(await modal.getByRole('button',{name:'Open file: Child note.md'}).count(),0);
  assert.ok(await modal.getByRole('button',{name:'Show more'}).isVisible());
  await modal.getByRole('button',{name:'Back',exact:true}).tap();
  assert.equal(await modal.locator('.duo-current-folder-path').textContent(),'Projects/Subfolder');
  await modal.getByRole('button',{name:'Forward',exact:true}).tap();
  assert.equal(await modal.locator('.duo-current-folder-path').textContent(),'Projects');
  await modal.getByRole('button',{name:'Open folder: Subfolder'}).tap();
  const filter = modal.getByRole('searchbox',{name:'Filter this folder'});
  await filter.fill('sibling');
  assert.equal(await modal.locator('.duo-current-folder-row').count(),1);
  await modal.getByRole('button',{name:'Open file: Sibling note.md'}).tap();
  await page.waitForFunction(()=>window.opened.at(-1)==='Projects/Subfolder/Sibling note.md');
  assert.equal(await modal.count(),0);
  await inspect(()=>window.fixture.setActiveNote(null));
  await run('browse-current-folder');
  assert.equal(await modal.count(),0);
  assert.equal(await inspect(()=>window.notices.at(-1)),'Open a file first to browse its folder.');
  await inspect(()=>window.fixture.setActiveNote('Root note.md'));
  await openAll();
  await page.locator('.duo-all-buttons [data-action-id="browse-current-folder"]').tap();
  assert.equal(await modal.locator('.duo-current-folder-path').textContent(),'Vault root');
  assert.ok(await modal.getByRole('button',{name:'Up one folder'}).isDisabled());
  assert.equal(await modal.getByRole('button',{name:'Open file: Root note.md'}).getAttribute('aria-current'),'true');
  await modal.getByRole('button',{name:'Open file: Root note.md'}).tap();
  assert.equal(await modal.count(),0);
  await inspect(()=>window.fixture.setActiveNote('Projects/Subfolder/Child note.md'));
  for (const [id,command] of Object.entries({
    home:'vault-control-center:open-vault-control-center','folder-navigator':'fjg-note-navigator-toolbar:open-folder-navigator',
    tasks:'fjg-task-manager:open-dashboard',agenda:'agenda-capture:open-agenda-center',
    omnisearch:'omnisearch:show-modal',follow:'fjg-file-focus-duo:reveal-active-file',
    'delete-note':'app:delete-file','move-note':'file-explorer:move-file','auto-title':'auto-title:generate-title',
    'semantic-links':'semantic-graph-builder:open-link-suggestions'
  })) {
    await run(id);
    assert.equal(await inspect(()=>window.command),command,id);
  }
  await run('properties');
  assert.deepEqual(await inspect(()=>window.properties),{path:'Projects/Subfolder/Child note.md',properties:{title:'Child note',location:'Projects/Subfolder',tags:[]}});
  await run('quick-format');
  assert.ok((await inspect(()=>window.notices)).some(n=>n.includes('Enable AI Grammar Corrector')));
  await run('brief'); assert.equal(await inspect(()=>window.briefOpened),true);
  const selectedFolder = await panel.locator('.duo-shortcut-context').textContent();
  await run('dashboard'); assert.equal(await inspect(()=>window.dashboardFolder),selectedFolder);
  await run('folder-tags'); assert.equal(await inspect(()=>window.tagFolder),selectedFolder);
  await run('voice'); assert.deepEqual(await inspect(()=>window.voiceSelection),{folder:selectedFolder,note:'Projects/Subfolder/Child note.md'});
  await run('new-folder'); assert.equal(await inspect(()=>window.modals.at(-1)),'VaultChangeModal');
  await run('new-note'); assert.equal(await inspect(()=>window.modals.at(-1)),'VaultChangeModal');
  await run('folder-sort'); assert.ok((await inspect(()=>window.lastMenu.map(m=>m.title))).includes('Folder Name (A to Z)'));
  await run('file-sort'); assert.ok((await inspect(()=>window.lastMenu.map(m=>m.title))).includes('Reverse Order'));
  const sub = panel.locator('[data-action-id="subfolders"]');
  const originallyIncluded = await inspect(() => window.fixture.plugin.settings.showFilesFromSubFolders);
  for (const include of [!originallyIncluded, originallyIncluded]) {
    await run('subfolders');
    await page.waitForFunction(state => window.notices.at(-1) === `Subfolder files: ${state ? 'On' : 'Off'}`, include);
    assert.equal(await sub.getAttribute('aria-label'), `${include ? 'Hide' : 'Include'} files from subfolders`);
    assert.equal(await inspect(() => window.fixture.plugin.settings.showFilesFromSubFolders),include);
  }
  await run('settings'); assert.equal(await inspect(()=>window.settingsTab),'fjg-file-focus-duo');
  await run('pin'); assert.equal(await inspect(()=>window.shortcutPanePinned),true);
  for (const name of ['recent','bookmarks']) {
    await run(name); const launcher=page.getByRole('dialog',{name:'Launcher'}); assert.ok(await launcher.isVisible());
    await launcher.getByRole('button',{name:'Close',exact:true}).tap();
  }
  assert.equal(await panel.locator('[data-action-id="reveal"]').count(),0);
  await inspect(()=>window.fixture.setSetting('revealActiveFileButton',true));
  await run('reveal'); assert.equal(await inspect(()=>window.command),'fjg-file-focus-duo:reveal-active-file');
  await run('collapse'); await run('expand');
  await run('back');
  await page.getByRole('button',{name:'Shortcuts',exact:true}).tap();
  const context = panel.locator('.duo-shortcut-context');
  assert.notEqual(await context.textContent(),selectedFolder);
  await run('root');
  await page.getByRole('button',{name:'Shortcuts',exact:true}).tap();
  assert.equal(await context.textContent(),'/');
  await run('root-files');
  assert.equal(await panel.locator('[data-action-id="root-files"]').getAttribute('aria-label'),'Hide vault-root files');
  await run('folders');
  assert.equal(await panel.count(),0);
  await page.getByRole('button',{name:'Shortcuts',exact:true}).tap();
  await run('close-pane'); assert.equal(await inspect(()=>window.shortcutPaneClosed),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: active note beats sidebar highlight in Shortcuts and All Buttons, root/no file handling, folder context, real sort menus, and companion command routing with test doubles.');
  await browser.close();
})().catch(error=>{console.error(error);process.exit(1);});
