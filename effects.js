/* Browser-local creative effects. Identical processing for preview and export. */
(function(root){
  'use strict';
  const looks={none:'Original',cinema:'Cinéma',vivid:'Éclat',noir:'Noir intense',sepia:'Vintage',neon:'Néon',duo:'Duotone',solar:'Solarisation',negative:'Négatif',thermal:'Pseudo-thermique',pop:'Pop art',poster:'Affiche',pixel:'Pixel art',mirror:'Miroir',kaleido:'Kaléidoscope',glitch:'Glitch animé',wave:'Ondulation animée'};
  const textures={none:'Aucune',vignette:'Vignettage',grain:'Grain argentique',scan:'Écran rétro',leak:'Fuite de lumière',pulse:'Pulsation colorée'};
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function normalize(config={}){return{look:Object.hasOwn(looks,config.look)?config.look:'none',amount:clamp(Number.isFinite(+config.amount)?+config.amount:75,0,100),texture:Object.hasOwn(textures,config.texture)?config.texture:'none',textureAmount:clamp(Number.isFinite(+config.textureAmount)?+config.textureAmount:45,0,100)};}
  function active(c){return c.look!=='none'&&c.amount>0||c.texture!=='none'&&c.textureAmount>0;}
  function apply(data,w,h,config,time=0){
    const c=normalize(config),a=c.amount/100,t=c.textureAmount/100,look=c.look,texture=c.texture;if(!active(c))return data;
    if(w<1||h<1||data.length!==w*h*4)throw new RangeError('Invalid image dimensions');
    const spatial=a>0&&['pixel','mirror','kaleido','glitch','wave'].includes(look),original=spatial?new Uint8ClampedArray(data):data;
    const block=Math.max(2,Math.round(Math.min(w,h)*.055)),steps=5,phase=time/480;const seed=Math.floor(time/100)|0;
    const clip=x=>clamp(x,0,255);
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
  function canvas(ctx,c,time=performance.now()){if(!active(c))return;const w=ctx.canvas.width,h=ctx.canvas.height;const image=ctx.getImageData(0,0,w,h);apply(image.data,w,h,c,time);ctx.putImageData(image,0,0);}
  const api={looks,textures,normalize,active,apply,canvas};root.SnapEffects=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
