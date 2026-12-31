/* Validate the real service worker and offline media workflow in Chromium with a simulated camera. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
(async()=>{
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');
    if(!u.pathname.startsWith('/Snaptemp/')){res.writeHead(404);res.end();return;}
    const relative=u.pathname.slice('/Snaptemp/'.length)||'index.html';
    const file=path.resolve(root,relative);
    if(!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}
    try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}
    catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox']});
    const origin='http://127.0.0.1:'+server.address().port,url=origin+'/Snaptemp/';
    const context=await browser.newContext({viewport:{width:430,height:860},permissions:['camera'],acceptDownloads:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(String(error)));
    await page.goto(url+'?v=0.28.0');
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,{},{timeout:20000});
    await page.locator('#openSettings').click();
    await page.locator('#pwaSettings summary').click();
    await page.waitForFunction(()=>document.querySelector('#pwaStatus').textContent.includes('Prêt hors connexion'));
    const manifest=await page.evaluate(async()=>await (await fetch(document.querySelector('link[rel=manifest]').href)).json());
    assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');
    for(const icon of manifest.icons){const b=await page.evaluate(async src=>(await (await fetch(src)).blob()).type,icon.src);assert.equal(b,'image/png');}
    const cache=await page.evaluate(async()=>{const name=(await caches.keys()).find(n=>n.startsWith('snaptempo-shell:'));return (await (await caches.open(name)).keys()).map(r=>r.url);});
    assert.equal(cache.length,20);assert.ok(cache.every(x=>x.startsWith(url)&&!x.includes('karateoke')));
    await page.locator('#captureDelay').selectOption('0');
    await page.locator('#gifDuration').selectOption('2');
    await page.locator('#gifSize').selectOption('240');
    await page.locator('[data-close=settings]').click();
    await page.close();
    await context.setOffline(true);
    const offline=await context.newPage();offline.on('pageerror',error=>errors.push(String(error)));
    await offline.goto(url+'?offline=1',{waitUntil:'load'});
    assert.equal(await offline.title(),'SnapTempo');
    await offline.locator('#openSettings').click();
    await offline.locator('#pwaSettings summary').click();
    await offline.waitForFunction(()=>document.querySelector('#pwaStatus').textContent.includes('Prêt hors connexion'));
    assert.equal(await offline.locator('#captureDelay').inputValue(),'0');
    await offline.locator('[data-close=settings]').click();
    await offline.locator('#startCamera').click();
    await offline.waitForFunction(()=>document.querySelector('#video').videoWidth>0&&!document.querySelector('#shutter').disabled,{},{timeout:15000});
    await offline.locator('#shutter').click();
    await offline.locator('#preview').waitFor({state:'visible',timeout:20000});
    await offline.waitForFunction(()=>!document.querySelector('#download').disabled);
    const download=offline.waitForEvent('download');await offline.locator('#download').click();
    assert.match((await download).suggestedFilename(),/\.jpg$/);
    await offline.locator('[data-close=preview]').click();
    await offline.locator('[data-mode=gif]').click();
    await offline.locator('#shutter').click();
    await offline.locator('#preview').waitFor({state:'visible',timeout:25000});
    await offline.waitForFunction(()=>!document.querySelector('#download').disabled);
    const gif=offline.waitForEvent('download');await offline.locator('#download').click();assert.match((await gif).suggestedFilename(),/\.gif$/);
    await offline.locator('[data-close=preview]').click();
    await offline.locator('#openReference').click();
    await offline.locator('#referenceFile').setInputFiles(path.join(root,'icons/icon-192.png'));
    await offline.waitForFunction(()=>reference?.aiMask&&document.querySelector('#referenceMode').value==='ai',{},{timeout:120000});
    // With offline AI, require an actual anchor-worker reply before testing edges.
    await offline.evaluate(()=>{document.querySelector('#referenceEditor').close();alignmentEnabled=true;refreshAlignmentGuide();refreshLiveContours();});
    await offline.waitForFunction(()=>['ancre IA prête','ancre insuffisante','suivi vérifié'].includes(hybridTick.status)||hybridTick.status?.startsWith('perte :'),{},{timeout:120000});
    await offline.evaluate(()=>{alignmentEnabled=false;refreshAlignmentGuide();refreshLiveContours();});
    assert.equal(await offline.evaluate(()=>hybridState().worker),null);
    await offline.locator('#openReference').click();
    // Switch to the deterministic local edge pipeline, then exercise the actual
    // alignment worker with the simulated camera while the browser is offline.
    await offline.locator('#referenceMode').selectOption('edges');
    await offline.waitForFunction(()=>reference&&!referenceJob&&referenceMode==='edges');
    await offline.evaluate(()=>document.querySelector('#referenceEditor').close());
    await offline.evaluate(()=>{alignmentEnabled=true;refreshAlignmentGuide();refreshLiveContours();});
    await offline.waitForFunction(()=>geometricWorker.metrics?.shape?.ms>=0,{},{timeout:30000});
    assert.ok(await offline.evaluate(()=>searchState().worker&&geometricWorker.metrics.shape.age>=0));
    await offline.evaluate(()=>{alignmentEnabled=false;refreshAlignmentGuide();refreshLiveContours();});
    assert.equal(await offline.evaluate(()=>searchState().worker),null);
    assert.equal(await offline.evaluate(()=>navigator.onLine),false);
    assert.deepEqual(errors,[]);
    const later=await offline.evaluate(async()=>{const name=(await caches.keys()).find(n=>n.startsWith('snaptempo-shell:'));return (await (await caches.open(name)).keys()).map(r=>r.url);});
    assert.deepEqual(later.sort(),cache.sort());
    console.log('PASS: manifest, complete static cache, offline restart, settings, simulated camera, JPEG and GIF downloads, offline IA reference, no media cached');
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
