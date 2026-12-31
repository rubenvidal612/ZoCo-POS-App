// Find a dark, outlined ellipse in the right half of a printed style label.
// The OCR receives only the interior, removing the rim that often hides digits.
export function findSizeOval(rgba,width,height){
 if(width<60||height<40||rgba.length<width*height*4)return null;
 const start=Math.floor(width*.52),W=width-start,H=height;
 const lum=new Uint8Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*width+x+start)*4;lum[y*W+x]=(rgba[i]*77+rgba[i+1]*150+rgba[i+2]*29)>>8;}
 let best=null;
 for(const threshold of [80,110,140,170,195]){
  const visited=new Uint8Array(W*H),stack=new Int32Array(W*H);
  for(let i=0;i<lum.length;i++){
   if(visited[i]||lum[i]>=threshold)continue;let n=0,count=0,x0=W,x1=0,y0=H,y1=0;stack[n++]=i;visited[i]=1;
   const pixels=[];
   while(n){const j=stack[--n],x=j%W,y=(j/W)|0;count++;if(count<=W*H*.32)pixels.push(j);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=W||yy>=H)continue;const k=yy*W+xx;if(!visited[k]&&lum[k]<threshold){visited[k]=1;stack[n++]=k;}}
   }
   const bw=x1-x0+1,bh=y1-y0+1,ratio=bw/bh,density=count/(bw*bh);
   if(bw<width*.10||bh<height*.12||bw>W*.98||bh>height*.85||ratio<.85||ratio>2.3||density<.018||density>.29||x0<1||x1>=W-1||y0<1||y1>=H-1)continue;
   let top=0,bottom=0,left=0,right=0,center=0,corners=0;
   for(const p of pixels){const x=(p%W-x0)/bw,y=(((p/W)|0)-y0)/bh;
    if(x>.25&&x<.75&&y<.17)top++;if(x>.25&&x<.75&&y>.83)bottom++;
    if(y>.25&&y<.75&&x<.17)left++;if(y>.25&&y<.75&&x>.83)right++;
    if(x>.28&&x<.72&&y>.28&&y<.72)center++;
    if((x<.14||x>.86)&&(y<.14||y>.86))corners++;
   }
   if(Math.min(top,bottom,left,right)<Math.max(2,count*.025)||center>count*.18||corners>count*.12)continue;
   const score=Math.min(top,bottom,left,right)/count-.2*Math.abs(ratio-1.45)-.15*density+Math.min(.12,bw/width*.3);
   if(!best||score>best.score)best={x:(x0+start)/width,y:y0/height,w:bw/width,h:bh/height,score};
  }
 }
 return best?{x:best.x,y:best.y,w:best.w,h:best.h}:null;
}
