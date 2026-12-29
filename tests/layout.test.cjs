/* Verify that the capture mode controls are inside the camera preview, not the command bar. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const view=html.match(/<section class="viewfinder"[\s\S]*?<\/section>/)[0];
const controls=html.match(/<section class="controls"[\s\S]*?<\/section>/)[0];
assert.deepEqual([...view.matchAll(/data-mode="(photo|selfie|gif)"/g)].map(m=>m[1]),['photo','selfie','gif']);
assert.ok(!controls.includes('data-mode'));
for(const id of ['shutter','galleryButton','sound'])assert.ok(controls.includes('id="'+id+'"'));
for(const id of ['openSettings','flipCamera','cancel','status','countdown'])assert.ok(view.includes('id="'+id+'"'));
assert.match(html,/\.app \.mode\{position:absolute;z-index:2;bottom:4px;/);
assert.match(html,/\.app \.top-overlay \.flip\{margin-right:0\}/);
assert.match(html,/\.app \.bottom-overlay\{bottom:58px;z-index:4\}/);
assert.match(html,/grid-template-areas:"view controls";grid-template-columns:minmax\(0,1fr\) calc\(80px/);
assert.match(html,/<main class="app" id="captureApp">/);
assert.match(html,/\.app\.capturing header,\.app\.capturing \.top-overlay,\.app\.capturing \.mode,\.app\.capturing \.controls\{visibility:hidden;pointer-events:none\}/);
assert.match(html,/\.app\.capturing \.bottom-overlay\{bottom:6px\}/);
console.log('PASS: capture mode overlay, accessible capture controls, landscape rail structure');
