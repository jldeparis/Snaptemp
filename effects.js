/* Browser-local creative effects. Identical processing for preview and export. */
(function(root){
  'use strict';
  const looks={none:'Original',cinema:'Cinéma',vivid:'Éclat',noir:'Noir intense',sepia:'Vintage',neon:'Néon',duo:'Duotone',solar:'Solarisation',negative:'Négatif',thermal:'Pseudo-thermique',pop:'Pop art',poster:'Affiche',pixel:'Pixel art',mirror:'Miroir',kaleido:'Kaléidoscope',glitch:'Glitch animé',wave:'Ondulation animée',
    pencil:'Crayon',watercolor:'Aquarelle',oil:'Peinture à l’huile',comic:'Bande dessinée',engrave:'Gravure',facets:'Facettes',
    hdr:'HDR simulé',selective:'Rouge sélectif',tilt:'Tilt-shift',bokeh:'Flou radial',polaroid:'Polaroid',infrared:'Infrarouge simulé',
    fisheye:'Œil de poisson',funhouse:'Miroir déformant',stained:'Vitrail',prism:'Prisme',double:'Double image',cyanotype:'Cyanotype',emboss:'Relief',glow:'Halo doux'};
  const groups={
    colors:{label:'Couleurs',ids:['none','cinema','vivid','noir','sepia','neon','duo','solar','negative','thermal','cyanotype','infrared','selective']},
    art:{label:'Artistiques',ids:['none','pop','poster','pencil','watercolor','oil','comic','engrave','facets','stained','emboss']},
    photo:{label:'Photographiques',ids:['none','hdr','tilt','bokeh','polaroid','double','glow']},
    warp:{label:'Déformations',ids:['none','pixel','mirror','kaleido','glitch','wave','fisheye','funhouse','prism']},
    motion:{label:'Animations GIF',ids:[]}
  };
  const motions={none:'Sans effet temporel',boomerang:'Boomerang',echo:'Écho temporel',trails:'Traînées de mouvement',stop:'Stop motion',zoom:'Zoom animé',rotate:'Rotation animée',morph:'Morphing géométrique',clones:'Dédoublement',particles:'Particules',freeze:'Gel temporel'};
  const textures={none:'Aucune',vignette:'Vignettage',grain:'Grain argentique',scan:'Écran rétro',leak:'Fuite de lumière',pulse:'Pulsation colorée'};
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const percent=(n,fallback)=>clamp(Number.isFinite(+n)?+n:fallback,0,100);
  function normalize(config={}){return{look:Object.hasOwn(looks,config.look)?config.look:'none',amount:percent(config.amount,75),texture:Object.hasOwn(textures,config.texture)?config.texture:'none',textureAmount:percent(config.textureAmount,45),secondLook:Object.hasOwn(looks,config.secondLook)?config.secondLook:'none',secondAmount:percent(config.secondAmount,45),motion:Object.hasOwn(motions,config.motion)?config.motion:'none',motionAmount:percent(config.motionAmount,75)};}
  function active(c){return c.look!=='none'&&c.amount>0||c.texture!=='none'&&c.textureAmount>0||c.secondLook!=='none'&&c.secondAmount>0||c.motion!=='none'&&c.motionAmount>0;}
  function applyLayer(data,w,h,c,time=0){
    const a=c.amount/100,t=c.textureAmount/100,look=c.look,texture=c.texture;
    if((look==='none'||a<=0)&&(texture==='none'||t<=0))return data;
    if(w<1||h<1||data.length!==w*h*4)throw new RangeError('Invalid image dimensions');
    const spatial=a>0&&['pixel','mirror','kaleido','glitch','wave','pencil','watercolor','oil','comic','engrave','facets','hdr','tilt','bokeh','fisheye','funhouse','stained','prism','double','emboss','glow'].includes(look),original=spatial?new Uint8ClampedArray(data):data;
    const block=Math.max(2,Math.round(Math.min(w,h)*.055)),steps=5,phase=time/480;const seed=Math.floor(time/100)|0;
    const clip=x=>clamp(x,0,255),radius=Math.max(1,Math.round(Math.min(w,h)*.012)),cell=Math.max(4,Math.round(Math.min(w,h)*.045));
    const at=(x,y)=>(clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1))*4;
    const light=i=>.2126*original[i]+.7152*original[i+1]+.0722*original[i+2];

    for(let y=0;y<h;y++){
      const dy=h>1?(y/(h-1)*2-1):0,shift=Math.round(Math.sin(y*.08+phase*2)*w*.04),slice=Math.sin(Math.floor(y/Math.max(1,h/16))*17+Math.floor(time/110)*3)>0.65?Math.round(w*.07*Math.sin(phase*4)):0;
      for(let x=0;x<w;x++){
        const i=(y*w+x)*4;let r=original[i],g=original[i+1],b=original[i+2],rr=r,gg=g,bb=b;
        if(a>0){const lum=.2126*r+.7152*g+.0722*b;
          switch(look){
            case 'cinema':rr=(r-128)*1.12+137+lum*.07;gg=(g-128)*1.03+125;bb=(b-128)*1.15+138-lum*.12;break;
            case 'vivid':rr=(lum+(r-lum)*1.52-128)*1.1+128;gg=(lum+(g-lum)*1.52-128)*1.1+128;bb=(lum+(b-lum)*1.52-128)*1.1+128;break;
            case 'noir':rr=gg=bb=(lum-128)*1.48+118;break;
            case 'sepia':rr=.393*r+.769*g+.189*b;gg=.349*r+.686*g+.168*b;bb=.272*r+.534*g+.131*b;break;
            case 'neon':rr=clamp((r-b)*1.1+lum*.48+65,0,255);gg=clamp((g-r)*.9+lum*.8+25,0,255);bb=clamp((b-g)*1.2+lum*.67+112,0,255);break;
            case 'duo':rr=17+lum*.93;gg=27+lum*.68;bb=83+lum*.53;break;
            case 'solar':rr=r<128?r*2:(255-r)*2;gg=g<128?g*2:(255-g)*2;bb=b<128?b*2:(255-b)*2;break;
            case 'negative':rr=255-r;gg=255-g;bb=255-b;break;
            case 'thermal':{const q=lum/255;rr=255*clamp(3*q-1,0,1);gg=255*clamp(1.7-Math.abs(q-.55)*4,0,1);bb=255*clamp(1.25-2.6*q,0,1);break;}
            case 'pop':rr=lum>140?255:125;gg=lum>140?Math.round(g/64)*64:10;bb=lum>125?62:220;break;
            case 'poster':rr=Math.round(r/255*steps)*255/steps;gg=Math.round(g/255*steps)*255/steps;bb=Math.round(b/255*steps)*255/steps;break;
            case 'pixel':{const j=(Math.min(h-1,Math.floor(y/block)*block+Math.floor(block/2))*w+Math.min(w-1,Math.floor(x/block)*block+Math.floor(block/2)))*4;rr=original[j];gg=original[j+1];bb=original[j+2];break;}
            case 'mirror':case 'kaleido':{const sx=Math.min(x,w-1-x),sy=look==='kaleido'?Math.min(y,h-1-y):y,j=(sy*w+sx)*4;rr=original[j];gg=original[j+1];bb=original[j+2];break;}
            case 'glitch':{const d=Math.max(1,Math.round(w*.013)),sx=clamp(x+slice,0,w-1);rr=original[(y*w+clamp(sx+d,0,w-1))*4];gg=original[(y*w+sx)*4+1];bb=original[(y*w+clamp(sx-d,0,w-1))*4+2];break;}
            case 'wave':{const j=(y*w+clamp(x+shift,0,w-1))*4;rr=original[j];gg=original[j+1];bb=original[j+2];break;}
            case 'pencil':case 'comic':case 'engrave':case 'emboss':{
              const gx=light(at(x+radius,y))-light(at(x-radius,y)),gy=light(at(x,y+radius))-light(at(x,y-radius)),edge=Math.min(255,Math.abs(gx)+Math.abs(gy));
              if(look==='pencil'){rr=gg=bb=248-edge*.88-(255-lum)*.24;}
              else if(look==='comic'){const ink=edge>42?.24:1;rr=Math.round(r/51)*51*ink;gg=Math.round(g/51)*51*ink;bb=Math.round(b/51)*51*ink;}
              else if(look==='engrave'){const spacing=Math.max(3,radius*3),line=((x+y)%spacing===0&&lum<190)||((x-y+10*h)%spacing===0&&lum<85);rr=gg=bb=line?32:245-edge*.58;}
              else{rr=gg=bb=128+(gx+gy)*.85;}break;}
            case 'watercolor':case 'oil':case 'hdr':case 'tilt':case 'bokeh':case 'glow':{
              const dx=w>1?x/(w-1)*2-1:0,dist=dx*dx+dy*dy;
              const k=look==='watercolor'||look==='oil'?radius*2:radius*3;
              const p1=at(x-k,y),p2=at(x+k,y),p3=at(x,y-k),p4=at(x,y+k);
              let br=(r*2+original[p1]+original[p2]+original[p3]+original[p4])/6,bg=(g*2+original[p1+1]+original[p2+1]+original[p3+1]+original[p4+1])/6,bl=(b*2+original[p1+2]+original[p2+2]+original[p3+2]+original[p4+2])/6;
              if(look==='watercolor'){rr=32+Math.round(br/32)*28;gg=32+Math.round(bg/32)*28;bb=32+Math.round(bl/32)*28;}
              else if(look==='oil'){const q=at(Math.floor(x/radius)*radius,Math.floor(y/radius)*radius);rr=Math.round((br*.4+original[q]*.6)/36)*36;gg=Math.round((bg*.4+original[q+1]*.6)/36)*36;bb=Math.round((bl*.4+original[q+2]*.6)/36)*36;}
              else if(look==='hdr'){const lift=(128-lum)*.24;rr=r+(r-br)*.62+lift;gg=g+(g-bg)*.62+lift;bb=b+(b-bl)*.62+lift;}
              else if(look==='glow'){rr=r+(255-r)*br/255*.40;gg=g+(255-g)*bg/255*.40;bb=b+(255-b)*bl/255*.40;}
              else{const mix=clamp(look==='tilt'?(Math.abs(dy)-.18)*1.6:(dist-.10)*.9,0,1);rr=r+(br-r)*mix;gg=g+(bg-g)*mix;bb=b+(bl-b)*mix;}break;}
            case 'facets':case 'stained':{
              const cx=Math.floor(x/cell)*cell,cy=Math.floor(y/cell)*cell,localX=x-cx,localY=y-cy,upper=localX+localY<cell;
              const j=at(cx+cell*(upper?.28:.72),cy+cell*(upper?.28:.72));
              const line=look==='stained'&&(localX<1||localY<1||Math.abs(localX+localY-cell)<1.5);
              rr=line?24:Math.round(original[j]/40)*40;gg=line?24:Math.round(original[j+1]/40)*40;bb=line?24:Math.round(original[j+2]/40)*40;break;}
            case 'selective':{const warm=r>g*1.17&&r>b*1.14;rr=warm?r:lum;gg=warm?g:lum;bb=warm?b:lum;break;}
            case 'polaroid':rr=r*.87+35;gg=g*.85+26;bb=b*.78+19;break;
            case 'infrared':rr=clamp(g*1.28+35,0,255);gg=(r+b)*.34+23;bb=clamp(b*.88+g*.35,0,255);break;
            case 'cyanotype':rr=8+lum*.48;gg=31+lum*.78;bb=65+lum*.72;break;
            case 'fisheye':case 'funhouse':{
              const dx=w>1?x/(w-1)*2-1:0,dist=dx*dx+dy*dy,zoom=look==='fisheye'?(.55+.35*Math.min(2,dist)):1;
              const sx=look==='fisheye'?dx*zoom:dx+.21*Math.sin(dy*3.5),sy=look==='fisheye'?dy*zoom:dy+.12*Math.sin(dx*4);
              const j=at((sx+1)*(w-1)/2,(sy+1)*(h-1)/2);rr=original[j];gg=original[j+1];bb=original[j+2];break;}
            case 'prism':{const d=Math.max(1,Math.round(w*.025));rr=original[at(x+d,y-radius)];gg=original[i+1];bb=original[at(x-d,y+radius)+2];break;}
            case 'double':{const j=at(x+w*.11,y-h*.07);rr=.56*r+.44*original[j];gg=.56*g+.44*original[j+1];bb=.56*b+.44*original[j+2];break;}
          }
        }
        r+=(clip(rr)-r)*a;g+=(clip(gg)-g)*a;b+=(clip(bb)-b)*a;
        if(texture!=='none'&&t>0){const dx=w>1?x/(w-1)*2-1:0;
          switch(texture){
            case 'vignette':{const f=1-t*.58*clamp((dx*dx+dy*dy-.14)/1.45,0,1);r*=f;g*=f;b*=f;break;}
            case 'grain':{const hash=Math.imul(x+Math.imul(y,257)+Math.imul(seed,7919),0x45d9f3b)>>>0,n=((hash^(hash>>>16))&255)-128;r+=n*t*.36;g+=n*t*.36;b+=n*t*.36;break;}
            case 'scan':{const band=Math.floor(y/Math.max(1,Math.round(h/160)))%3,f=band===0?1-.48*t:1;r*=f;g*=f;b*=f;break;}
            case 'leak':{const f=t*.63*clamp(1-Math.abs(dx+1)*.92-Math.abs(dy+.75)*.26,0,1);r+=(255-r)*f;g+=(155-g)*f;b+=(72-b)*f;break;}
            case 'pulse':{const f=t*.3*(1+Math.sin(phase))/2;r+=(255-r)*f;g+=(64-g)*f;b+=(225-b)*f;break;}
          }
        }
        data[i]=r;data[i+1]=g;data[i+2]=b;
      }
    }
    return data;
  }
  function apply(data,w,h,config,time=0){
    const c=normalize(config);
    if(c.secondLook!=='none'&&c.secondAmount>0){
      applyLayer(data,w,h,{...c,texture:'none'},time);
      return applyLayer(data,w,h,{...c,look:c.secondLook,amount:c.secondAmount},time);
    }
    return applyLayer(data,w,h,c,time);
  }
  /* Use frame references in the plan: no full-sized duplicate frame array. */
  function framePlan(raw,config){
    const c=normalize(config),count=raw.frames.length,plan=[],movement=c.motionAmount>0?c.motion:'none';
    const indices=Array.from({length:count},(_,i)=>i);
    if(movement==='boomerang')for(let i=count-2;i>0;i--)indices.push(i);
    const hold=1+Math.ceil(c.motionAmount/34);
    let time=0;
    for(const i of indices){
      const source=movement==='stop'?Math.floor(i/hold)*hold:i,delay=Math.max(1,raw.delays[i]||10);
      plan.push({index:source,delay,time,phase:count>1?i/count:0});time+=delay*10;
    }
    return {frames:plan,duration:time};
  }
  function renderFrame(raw,entry,config,read=i=>raw.frames[i]){
    const c=normalize(config),w=raw.width,h=raw.height,original=read(entry.index),out=new Uint8ClampedArray(original),a=c.motionAmount/100;
    const kind=a>0?c.motion:'none',angle=entry.phase*2*Math.PI;
    const at=(x,y)=>(clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1))*4;
    if(['echo','trails','zoom','rotate','morph','clones','freeze'].includes(kind)){
      const previous=['echo','trails'].includes(kind)?read(Math.max(0,entry.index-1)):original,older=kind==='trails'?read(Math.max(0,entry.index-2)):original,first=kind==='freeze'?read(0):original;
      const zoom=1+a*.40*(.5-.5*Math.cos(angle)),theta=Math.sin(angle)*a*.30,co=Math.cos(theta),si=Math.sin(theta);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=(y*w+x)*4,dx=x-(w-1)/2,dy=y-(h-1)/2;let j=i,source=original,mix=a;
        if(kind==='echo'){source=previous;mix=a*.48;}
        else if(kind==='trails'){for(let k=0;k<3;k++)out[i+k]=original[i+k]*(1-a*.55)+a*(previous[i+k]*.35+older[i+k]*.20);continue;}
        else if(kind==='zoom'){j=at(dx/zoom+(w-1)/2,dy/zoom+(h-1)/2);mix=1;}
        else if(kind==='rotate'){j=at(dx*co+dy*si+(w-1)/2,-dx*si+dy*co+(h-1)/2);mix=1;}
        else if(kind==='morph'){j=at(x+Math.sin(dy/Math.max(1,h)*14+angle)*w*.12*a,y+Math.sin(dx/Math.max(1,w)*12-angle)*h*.07*a);mix=1;}
        else if(kind==='clones'){const shift=Math.round(w*.14*a),left=at(x-shift,y),right=at(x+shift,y);for(let k=0;k<3;k++)out[i+k]=original[i+k]*(1-a*.55)+a*.275*(original[left+k]+original[right+k]);continue;}
        else if(kind==='freeze'){source=first;mix=a*clamp((w*.58-x)/Math.max(1,w*.12),0,1);}
        for(let k=0;k<3;k++)out[i+k]=original[i+k]+(source[j+k]-original[i+k])*mix;
      }
    }
    if(kind==='particles'){
      const count=Math.ceil(65*a),r=Math.max(1,Math.round(Math.min(w,h)*.007));
      for(let n=0;n<count;n++){const x=Math.floor(((Math.imul(n+1,73856093)>>>0)%1009)/1009*w),y=Math.floor(((n*.61803398875+entry.phase*(1+(n%3)))%1)*h);for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(dx*dx+dy*dy>r*r||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;const i=((y+dy)*w+x+dx)*4;for(let k=0;k<3;k++)out[i+k]+=(255-out[i+k])*.82*a;}}
    }
    return apply(out,w,h,c,entry.time);
  }
  function canvas(ctx,c,time=performance.now()){if(!active(c))return;const w=ctx.canvas.width,h=ctx.canvas.height;const image=ctx.getImageData(0,0,w,h);apply(image.data,w,h,c,time);ctx.putImageData(image,0,0);}
  const api={looks,textures,groups,motions,normalize,active,apply,canvas,framePlan,renderFrame};root.SnapEffects=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
