// Local-only visual change detector for the rapid AI scanner. It does not
// recognize a label or send frames anywhere, and cannot identify physical boxes.
export const SAMPLE_W=64,SAMPLE_H=32;
export function labelSignature(rgba,w=SAMPLE_W,h=SAMPLE_H){
 if(!rgba||w!==SAMPLE_W||h!==SAMPLE_H||rgba.length!==w*h*4)return null;
 const grey=new Uint8Array(w*h),hist=new Uint16Array(256);
 for(let i=0;i<grey.length;i++){const j=i*4,v=Math.round(.299*rgba[j]+.587*rgba[j+1]+.114*rgba[j+2]);grey[i]=v;hist[v]++;}
 function percentile(q){let sum=0;for(let i=0;i<256;i++){sum+=hist[i];if(sum>=grey.length*q)return i;}return 255;}
 const lo=percentile(.03),hi=percentile(.97),span=hi-lo;if(span<24)return {usable:false,data:grey};
 const values=new Uint8Array(grey.length);let edges=0;
 for(let i=0;i<grey.length;i++)values[i]=Math.max(0,Math.min(255,Math.round((grey[i]-lo)*255/span)));
 for(let y=1;y<h;y++)for(let x=1;x<w;x++){let i=y*w+x;if(Math.abs(values[i]-values[i-1])>38||Math.abs(values[i]-values[i-w])>38)edges++;}
 const density=edges/((w-1)*(h-1));return {usable:density>=.018&&density<=.55,data:values};
}
export function labelDistance(a,b){
 if(!a?.usable||!b?.usable)return {mean:1,block:1};
 const w=SAMPLE_W,h=SAMPLE_H;
 let best={mean:1,block:1};
 // Ignore tiny translations of the same label, with normalized luminance.
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  let total=0,n=0;const blocks=new Float64Array(8),counts=new Uint16Array(8);
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
   const dif=Math.abs(a.data[y*w+x]-b.data[(y+dy)*w+x+dx])/255,block=Math.min(3,Math.floor(x*4/w))+4*Math.min(1,Math.floor(y*2/h));total+=dif;n++;blocks[block]+=dif;counts[block]++;
  }
  const mean=total/n;if(mean<best.mean)best={mean,block:Math.max(...blocks.map((x,i)=>counts[i]?x/counts[i]:0))};
 }
 return best;
}
export const looksStable=(a,b)=>{const d=labelDistance(a,b);return d.mean<.035&&d.block<.15;};
export const looksDifferent=(a,b)=>{const d=labelDistance(a,b);return d.mean>.075||d.block>.22;};
