// Runs the real Duo React/Recoil lists with a spy at the Navigator plugin boundary.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.DUO_BROWSER_BIN || '/Volumes/Extreme SSD/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        headless: true,
    });
    try {
        const page = await browser.newPage({viewport: {width: 867, height: 750}, hasTouch: true});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => localStorage.setItem('fjgFileFocusDuo-mobile-panel', 'folders'));
        await page.goto('http://127.0.0.1:8847/tests/browser/index.html');
        await page.evaluate(() => {
            document.body.classList.add('is-mobile', 'is-phone');
            Object.assign(document.getElementById('panel').style, {width: '867px', height: '650px'});
            window.requests = [];
            window.fixture.app.plugins.getPlugin = id => id !== 'fjg-note-navigator-toolbar' ? null : ({
                openFolderNavigatorAtPath(path, choose) { window.requests.push(path); window.pickFromNavigator = choose; return true; },
            });
        });
        const toolbar = page.getByRole('toolbar', {name: 'File Focus Duo', exact: true});
        await page.getByRole('button', {name:'Open Projects folder', exact:true}).tap();
        await page.getByRole('button', {name:'Open Subfolder folder', exact:true}).tap();
        const row = page.getByRole('button', {name:'Open Child note', exact:true});
        await row.click({modifiers:['Shift']});
        assert.deepEqual(await page.evaluate(() => window.requests), ['Projects/Subfolder']);
        assert.deepEqual(await page.evaluate(() => window.opened), []);
        await page.evaluate(() => window.pickFromNavigator('Projects/Subfolder/Sibling note.md'));
        assert.deepEqual(await page.evaluate(() => window.opened), ['Projects/Subfolder/Sibling note.md']);
        await row.click({modifiers:['Shift', 'Control']});
        assert.deepEqual(await page.evaluate(() => window.requests), ['Projects/Subfolder']);
        await row.tap();
        assert.equal((await page.evaluate(() => window.opened)).at(-1), 'Projects/Subfolder/Child note.md');
        await row.click({button:'right'});
        await page.evaluate(() => window.lastMenu.find(item => item.title === 'Browse containing folder').run());
        assert.deepEqual(await page.evaluate(() => window.requests), ['Projects/Subfolder','Projects/Subfolder']);
        await toolbar.getByRole('button', {name:'Recent', exact:true}).tap();
        const launcher = page.getByRole('dialog', {name:'Launcher', exact:true});
        await launcher.getByRole('button', {name:/Note 0000/}).click({modifiers:['Shift']});
        await launcher.getByRole('button', {name:'Bookmarks', exact:true}).tap();
        await launcher.getByRole('button', {name:/Note 0001/}).click({modifiers:['Shift']});
        assert.deepEqual(await page.evaluate(() => window.requests), ['Projects/Subfolder','Projects/Subfolder','Projects','Projects']);
        await page.evaluate(() => window.fixture.app.plugins.getPlugin = () => null);
        await launcher.getByRole('button', {name:/Note 0001/}).click({modifiers:['Shift']});
        assert.match((await page.evaluate(() => window.notices)).at(-1), /Enable or update FJG Note Navigator Toolbar/);
        assert.equal((await page.evaluate(() => window.opened)).at(-1), 'Projects/Subfolder/Child note.md');
        assert.deepEqual(errors, []);
        console.log('PASS: file rows, plain tap and Ctrl-Shift, long-press menu command, Recent/Bookmarks, exact destination, Navigator absence.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
