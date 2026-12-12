'use strict';
// 从仓库根目录运行 node scripts/check-ui.cjs。加 --capture 可重拍 docs/preview.png。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'), fs=require('node:fs');
const {pathToFileURL}=require('node:url');

async function check(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1340,height:880},locale:'zh-CN'}), errors=[];
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    const goto=file=>page.goto(pathToFileURL(path.resolve(file)).href);
    async function shot(){
      if(process.argv.includes('--capture')){
        fs.mkdirSync('docs',{recursive:true});
        await page.screenshot({path:'docs/preview.png',fullPage:true});
      }
    }
    await goto('index.html');
    const txt=id=>page.locator(id).innerText();
    assert.match(await txt('#stats'),/59 \/ 65/);
    await shot(); await page.click('[data-key=greedy]');
    assert.match(await txt('#stats'),/56 \/ 65/);
    await page.click('[data-key=cover]');
    assert.match(await txt('#comparison'),/65/);
    await page.click('[data-key=exact]');
    await page.click('[data-hard="0"]');
    assert.match(await txt('#message'),/重点/);
    await page.click('#undo');
    await page.click('[data-done="0"]');
    const n=Number(await page.inputValue('#minutes'));
    assert.ok(n<150);
    await page.reload();
    assert.equal(Number(await page.inputValue('#minutes')),n);
    await page.click('#reset');
    await page.locator('#minutes').fill('0');
    await page.locator('#minutes').press('Tab');
    assert.ok(await page.isVisible('.empty'));
    await page.click('#bankBtn');
    await page.fill('[data-time="0"]','50');
    await page.click('#saveBank');
    await page.click('#bankBtn');
    assert.equal(await page.inputValue('[data-time="0"]'),'50');
    await page.setInputFiles('#file',{name:'err.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await page.waitForFunction(()=>document.getElementById('editorStatus').textContent.includes('失败'));
    await page.click('#default');
    const [file]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
    assert.match(fs.readFileSync(await file.path(),'utf8'),/59\/65/);
    for(const w of [365,390,768,810,950]){await page.setViewportSize({width:w,height:800});
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),'width '+w);}
    assert.deepEqual(errors,[]);
    console.log('ExamOptimizer · Chrome '+browser.version()+' 界面验收通过');
  }finally{
    await browser.close();
  }
}
check().catch(e=>{console.error(e);process.exitCode=1});
