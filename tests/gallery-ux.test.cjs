/* Exercise filtered navigation, original comparison, and locally persisted favorite IDs. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const fx=require('../effects.js'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const core=html.slice(html.indexOf("let galleryFilter='all'"),html.indexOf('// Keep original pixels'));
const exp=html.slice(html.indexOf('function exportReady(ready){'),html.indexOf('function shareAvailability('));
const fav=html.slice(html.indexOf('function readEffectFavorites(value){'),html.indexOf('function setSelection(){'));
const nodes=new Map(),storage=new Map(),revoked=[],shown=[],messages=[];
const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'',classList:{toggle(){}},setAttribute(){}});return nodes.get(id);};
const original={},edited={},a={mode:'photo',url:'blob:edited',originalBlob:original,blob:edited},b={mode:'gif',url:'blob:gif',originalBlob:original,blob:edited},c={mode:'selfie',url:'blob:selfie',originalBlob:original,blob:original};
const ctx=vm.createContext({$,SnapEffects:fx,editConfig:fx.normalize({look:'cinema',motion:'boomerang'}),captures:[a,b,c],current:a,editReady:true,editSource:{},guideMode:false,editMessage:m=>messages.push(m),
  URL:{createObjectURL:blob=>{assert.equal(blob,original);return 'blob:comparison';},revokeObjectURL:url=>revoked.push(url)},showCapture:item=>{shown.push(item);vm.runInContext('resetComparison()',ctx);ctx.current=item;},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},renderEffectGallery:()=>{}});
vm.runInContext(core+'\n'+exp+'\n'+fav,ctx);
const run=code=>vm.runInContext(code,ctx);
assert.equal(run("filterCaptures(captures,'photo').length"),2);assert.equal(run("filterCaptures(captures,'gif')[0]===captures[1]"),true);
run('refreshPreviewControls()');assert.equal($('previewPosition').textContent,'1/3');assert.equal($('previousCapture').disabled,true);
run('compareCapture()');assert.equal($('previewImage').src,'blob:comparison');assert.equal($('download').disabled,true);assert.equal($('share').disabled,true);assert.equal($('delete').disabled,true);assert.equal(a.url,'blob:edited');assert.equal(a.blob,edited);assert.equal(a.originalBlob,original);
run('compareCapture()');assert.equal($('previewImage').src,'blob:edited');assert.equal($('download').disabled,false);assert.deepEqual(revoked,['blob:comparison']);assert.equal(messages.at(-1),'');
run("galleryFilter='photo';moveCapture(1)");assert.equal(shown.at(-1),c);run('refreshPreviewControls()');assert.equal($('previewPosition').textContent,'2/2');assert.equal($('nextCapture').disabled,true);assert.equal($('compareOriginal').disabled,true);
run('moveCapture(1)');assert.equal(shown.length,1);run('guideMode=true;moveCapture(-1)');assert.equal(shown.length,1);run('guideMode=false;moveCapture(-1)');assert.equal(shown.at(-1),a);
run("editConfig=SnapEffects.normalize({look:'cinema',motion:'boomerang'});");$('effectCategory').value='colors';
run('toggleEffectFavorite()');assert.equal(JSON.parse(storage.get('snaptempo-effect-favorites')).looks[0],'cinema');
$('effectCategory').value='motion';run('toggleEffectFavorite()');assert.equal(JSON.parse(storage.get('snaptempo-effect-favorites')).motions[0],'boomerang');
run('toggleEffectFavorite()');assert.equal(JSON.parse(storage.get('snaptempo-effect-favorites')).motions.length,0);
assert.deepEqual(JSON.parse(run("JSON.stringify(readEffectFavorites({looks:['none','cinema','cinema','invalid'],motions:['boomerang','invalid']}))")),{looks:['cinema'],motions:['boomerang']});
console.log('PASS: photo/GIF filtering, bounded navigation, original URL lifecycle, export protection, favorite persistence and validation');
