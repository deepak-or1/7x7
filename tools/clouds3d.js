// Build the seamless cloud relief once, outside the app. One repeat covers 60 degrees.
const fs=require('node:fs'),z=require('node:zlib');
const W=3072,H=512,S=W/60,N=W*H;
let seed=16971;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const clamp=x=>Math.max(0,Math.min(1,x)), smooth=x=>clamp(x)**2*(3-2*clamp(x));
const field=Float32Array.from({length:256*256},()=>rand()-.5);
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j),p=(j&255)*256,q=((j+1)&255)*256;
 return (field[p+(i&255)]*(1-a)+field[p+((i+1)&255)]*a)*(1-b)+(field[q+(i&255)]*(1-a)+field[q+((i+1)&255)]*a)*b;
}
const depth=new Float32Array(N),tone=new Float32Array(N),alpha=new Float32Array(N),cirrus=new Float32Array(N);
function ball(cx,cy,w,h,z,r){
 for(let y=Math.max(0,Math.floor((cy-h)*S));y<=Math.min(H-1,(cy+h)*S);y++){
  const v=(y/S-cy)/h;
  for(let x=Math.floor((cx-w)*S);x<=(cx+w)*S;x++){
   const u=(x/S-cx)/w, f=1-u*u-v*v;
   if(f>0){
    const k=y*W+(x+W)%W;
    depth[k]=Math.max(depth[k],z+r*Math.sqrt(f));
   }
  }
 }
}
function billow(x,y,r,aspect,z,level){
 ball(x,y,r*aspect,r,z,r*.86);
 if(level===0)return;
 const n=level===1?6:8;
 for(let k=0;k<n;k++){
  const a=(k+rand()*.7)*Math.PI*2/n,sz=.27+rand()*.22,d=.63+rand()*.20;
  billow(x+Math.cos(a)*r*aspect*d,y+Math.sin(a)*r*d,r*sz,aspect*(.81+rand()*.33),z+r*(.18+rand()*.42),level-1);
 }
}
function group(x,y,r,w,level=2){
 billow(x,y,r,w,.24*r,level);
 for(let k=0;k<8;k++){
  const t=rand()*2-1;
  const rad=(.23+rand()*.32)*r*(1-.55*Math.abs(t));
  billow(x+t*r*w*1.52,y+r*(rand()*.94-.64),rad,w*(1.1+rand()*.44),r*(.68+rand()*.34),level-1)
 }
}
// The bay faces x=30. Keep an opening east of center for the sunset.
for(let i=0;i<55;i++) group(i*60/55,rand()*.78,.44+rand()*.52,1.55,1);
for(const a of [
 [1,1.5,1.44,1.48],[3,2.55,1.51,1.55],[5.4,1.84,1.06,1.36],[6.7,1.47,.96,1.2],
 [10.5,1.67,.84,1.36],[12,2.5,1.26,1.2],[14,1.43,.9,1.42],
 [15.6,1.8,1.55,1.48],[16.74,2.53,1.29,1.47],[19,1.8,1.32,1.34],
 [20.7,1.09,.72,1.87],[22.5,1.46,1.07,1.1],[23.83,2.16,1.48,1.26],
 [25.6,2.8,1.73,1.18],[27.24,4.46,1.89,1.05],[28.60,3.12,1.56,1.08],
 [29.68,2.51,1.19,1.1],[30.46,1.69,.87,1.55],[32.5,1.34,.66,1.58],
 [33.9,1.5,1.08,1.37],[35.45,2.38,1.41,1.09],[37.2,2.71,1.3,1.45],[39,1.9,1.13,1.55],
 [42,1.24,.91,1.5],[45,1.43,.98,1.32],[47.25,2.17,1.37,1.3],[49.5,1.5,1.1,1.34],
 [51.58,2.86,2.17,1.21],[52.2,4.57,1.68,1.04],[54,2.42,1.33,1.55],[57,1.64,.93,1.6]
])group(...a,2);
// A low, broad base keeps the tallest column attached to the cloud shelf.
ball(27.3,1.63,2.42,1.24,.12,1.01);
ball(27.2,1.08,2.14,.91,.14,1.09);
for(const a of [[5.4,6,.29,3.65],[8.45,3.8,.49,2.6],[10,4,.16,2.4],[13.45,5.8,.25,2.81],[15.1,6,.12,3.3],[20.4,4.28,.31,3.32],[22.4,4.34,.12,2.75],[23.75,5.9,.14,3.4],[30.7,6.15,.17,3.07],[31.47,6.07,.077,3.1],[33.27,3.79,.22,3.14],[34.36,3.89,.105,3.18],[39.3,5.68,.28,3.8],[42.7,3.98,.13,3.1],[44,4.18,.29,3.34],[47,5.15,.27,3],[56.9,5.7,.34,2.75],[59,5.86,.16,3.28]])group(...a,1);
function Z(x,y){return depth[Math.min(H-1,Math.max(y,0))*W+(x+W)%W]}
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 let k=y*W+x,d=depth[k];if(!d)continue;
 let dx=(Z(x+3,y)-Z(x-3,y))*S/6,dy=(Z(x,y+3)-Z(x,y-3))*S/6;
 let light=(.47*dx-.86*dy+.24)/Math.sqrt(1+dx*dx+dy*dy),oc=0,shade=0;
 for(let j of [3,7,13,25,40,63,90,122,152]){
  const h=Z(x-Math.round(j*.6),y+j);
  oc=Math.max(oc,smooth((h-d)*S/j*1.7+.2));
  shade+=h>0?.085:0;
 }
 const val=.44+.21*light-.16*oc+.09*(1-shade)+.21*smooth((y/S-.68)/4.4)-.26*shade;
 tone[k]=clamp(val);alpha[k]=1;
}
const raw=Buffer.alloc(H*(W*3+1));
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const u=x/S,v=y/S,k=y*W+x;
 const a=noise(u*1.8,v*2.3),b=noise(u*4,v*6),c=noise(u*12,v*16),t=noise(u*22,v*30);
 const wx=Math.round((.052*b+.026*c+.015*t)*S),wy=Math.round((.14*a+.065*b+.03*c+.012*t)*S);
 const i=Math.max(0,Math.min(H-1,y+wy))*W+(x+W+wx)%W;
 const val=clamp(tone[i]+a*.112+b*.068+c*.047+t*.016);
 const wispy=v+Math.sin(u*.418879)*.41-.14*a-.04*b;
 const veil=.68*noise(u*.25,wispy*2)+.32*noise(u*.6,wispy*4)+.14*noise(u*2,wispy*10);
 const haze=smooth((veil-.1)*3.9)*smooth((v-1)*.5)*smooth((9.7-v)*1.2);
 const at=(H-1-y)*(W*3+1)+1+x*3;
 raw[at]=alpha[i]*255;raw[at+1]=alpha[i]*Math.round(val*62)*4;raw[at+2]=Math.round(haze*31)*8;
}
const u32=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b};
function chunk(type,data){const body=Buffer.concat([Buffer.from(type),data]);return Buffer.concat([u32(data.length),body,u32(z.crc32(body))])}
fs.writeFileSync(process.argv[2]||'js/map3d/bank.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u32(W),u32(H),Buffer.from([8,2,0,0,0])])),chunk('IDAT',z.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]));
