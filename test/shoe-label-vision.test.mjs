import assert from 'node:assert/strict';
import {findSizeOval} from '../app/js/shoe-label-vision.js';
const w=600,h=280,rgba=new Uint8Array(w*h*4).fill(245);
for(let i=3;i<rgba.length;i+=4)rgba[i]=255;
assert.equal(findSizeOval(rgba,w,h),null);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const d=((x-490)/70)**2+((y-130)/48)**2;if(Math.abs(d-1)<.08){const i=(y*w+x)*4;rgba[i]=rgba[i+1]=rgba[i+2]=25;}}
const b=findSizeOval(rgba,w,h);assert(b);assert(Math.abs(b.x-420/600)<.025);assert(Math.abs(b.y-82/280)<.04);assert(Math.abs(b.w-140/600)<.03);
console.log('Size oval detection and empty image safety passed');
