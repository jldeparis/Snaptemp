/* Validate the static subpage, local asset, return link and session form. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'karateoke','index.html'),'utf8'),asset=fs.readFileSync(path.join(root,'karateoke','hero.webp'));
assert.ok(html.includes('Du tatami'));assert.ok(html.includes('href="../"'));assert.ok(html.includes('src="hero.webp"'));assert.ok(asset.length>10000);assert.equal(asset.subarray(8,12).toString(),'WEBP');
assert.ok(!fs.readFileSync(path.join(root,'index.html'),'utf8').includes('href="karateoke/"'));
assert.ok(!html.includes('https://'));assert.ok(html.includes('aucune réservation ni donnée envoyée'));
const elements=new Map(),$=id=>{if(!elements.has(id))elements.set(id,{value:'',classList:{add(){}},addEventListener(type,fn){this[type]=fn;}});return elements.get(id);};
let copied='';
const ctx=vm.createContext({document:{getElementById:$},navigator:{clipboard:{writeText:async text=>{copied=text;}}}});
vm.runInContext(html.split('<script>')[1].split('</script>')[0],ctx);
$('activity').value='Karateoke : karaté et karaoké';$('group').value='Amis / famille';$('participants').value='1 à 6 personnes';
$('sessionForm').submit({preventDefault(){}});
assert.match($('program').textContent,/initiation au karaté, passage au micro/);assert.equal($('copyProgram').hidden,false);
(async()=>{await $('copyProgram').click();assert.equal(copied,$('program').textContent);console.log('PASS: independent Karateoke page, local image and navigation, local session form and clipboard');})().catch(err=>{console.error(err);process.exitCode=1;});
