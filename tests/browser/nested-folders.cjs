const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const {pathToFileURL} = require('node:url');
const {resolve} = require('node:path');

(async () => {
    const browser = await chromium.launch({executablePath:process.env.DUO_BROWSER_BIN || undefined});
    try {
        for (const width of [264, 390, 867]) for (const lazy of [true, false]) {
            const page = await browser.newPage({viewport:{width:1000,height:780},hasTouch:true});
            const errors=[];
            page.on('pageerror', error=>errors.push(error.message));
            await page.addInitScript(()=>localStorage.setItem('fjgFileFocusDuo-mobile-panel','folders'));
            const url = pathToFileURL(resolve(__dirname,'index.html'));
            url.searchParams.set('lazy-folders',lazy?'1':'0');
            await page.goto(url.href);
            await page.evaluate(w=>{
                const panel=document.getElementById('panel');
                panel.style.width=w+'px';
                panel.style.height='650px';
            },width);
            await page.waitForFunction(expected=>document.querySelector('.duo-navigator')?.dataset.layout===expected,width>560?'columns':'drilldown');
            const row=name=>page.getByRole('button',{name:'Open '+name+' folder',exact:true});
            const chevron=name=>page.getByRole('button',{name:'Expand or collapse '+name,exact:true});
            await row('Projects').waitFor();
            assert.equal(await page.locator('[data-path="Projects/Subfolder"]').count(),lazy?0:1,'lazy children are not mounted when collapsed');
            assert.equal(await row('Subfolder').isVisible(),false);
            assert.equal(await chevron('Archive').count(),0,'no expand control on a leaf');
            const alignment = await page.evaluate(() => ['Projects', 'Archive', 'Sample pages'].map(path => {
                const line = document.querySelector(`[data-path="${path}"] > .fjgduo-folder-line`);
                const position = selector => line.querySelector(selector).getBoundingClientRect().left;
                return { icon: position('.fjgduo-folder-glyph'), label: position('.fjgduo-folder-name') };
            }));
            assert.deepEqual(alignment[1], alignment[0], 'leaf and branch icons and names align');
            assert.deepEqual(alignment[2], alignment[0], 'folder with files but no subfolders aligns with branch');
            assert.equal(await row('Archive').evaluate(el => el.previousElementSibling.tagName), 'SPAN', 'empty space is not interactive');

            assert.equal(await chevron('Projects').getAttribute('aria-expanded',{timeout:1500}),'false','collapsed folder still exposes expand control');
            const rootTitle=await page.locator('.duo-back').getAttribute('title');
            await chevron('Projects').tap();
            await row('Subfolder').waitFor();
            assert.equal(await chevron('Projects').getAttribute('aria-expanded'),'true');
            assert.equal(await page.locator('.duo-back').getAttribute('title'),rootTitle,'chevron does not navigate');
            await chevron('Projects').tap();
            await row('Subfolder').waitFor({state:'hidden'});
            await row('Projects').tap();
            await page.waitForFunction(()=>document.querySelector('.duo-back')?.title==='Fixture vault / Projects');
            await row('Subfolder').waitFor();
            if(width>560) {
                assert.equal(await chevron('Projects').getAttribute('aria-expanded'),'true','wide selection shows subfolders and files');
                await page.locator('.duo-file-column').getByRole('button',{name:'Open Note 0000',exact:true}).waitFor();
            }
            await row('Subfolder').tap();
            await page.locator('.duo-file-column').getByRole('button',{name:'Open Child note',exact:true}).waitFor();
            assert.deepEqual(errors,[]);
            console.log('PASS',width,'px',lazy?'lazy':'recursive','same-level alignment, expand, collapse and navigation');
            await page.close();
        }
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
