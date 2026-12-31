import assert from 'node:assert/strict';
import {labelSignature,labelDistance,looksDifferent,looksStable,SAMPLE_W as W,SAMPLE_H as H} from '../app/js/shoe-label-motion.js';
function synthetic(kind,{light=1,dx=0,dy=0}={}){
 const rgba=new Uint8Array(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const a=x-dx,b=y-dy;
 const dark=kind===0?((a>=8&&a<22&&b>=7&&b<15)&&(a%4<2||b%5<2))||((a>=40&&a<56&&b>=14&&b<24)&&(a%5<2||b%6<2)):kind===1?((a>=11&&a<28&&b>=17&&b<25)&&(a%4<2||b%4<2))||((a>=33&&a<54&&b>=6&&b<12)&&(a%5<2||b%3<1)):false;
 const v=Math.round((dark?35:220)*light);const i=(y*W+x)*4;rgba[i]=rgba[i+1]=rgba[i+2]=v;rgba[i+3]=255;}return labelSignature(rgba);
}
const a=synthetic(0),b=synthetic(1),dark=synthetic(0,{light:.75}),shift=synthetic(0,{dx:1,dy:1}),blank=synthetic(2);
assert(a.usable&&b.usable);assert(!blank.usable);assert(looksStable(a,a));assert(!looksDifferent(a,a));assert(looksStable(a,dark));assert(!looksDifferent(a,dark));assert(looksStable(a,shift));assert(!looksDifferent(a,shift));assert(looksDifferent(a,b));assert(!looksStable(a,b));assert.equal(labelDistance(a,a).mean,0);console.log('Local motion signature: blank, same, exposure, small shift, distinct label checks passed');
