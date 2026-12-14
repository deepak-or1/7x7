const field=new Uint8Array(width*height).fill(255);
const radius=.205*scale;
function paint(x,z,u,v,type){
  const ax=x*scale/unit,ay=z*scale/unit;
  const dx=(u-x)*scale/unit,dy=(v-z)*scale/unit,n=dx*dx+dy*dy;
  if(!n)return;
  const x0=Math.max(0,Math.floor(ax+Math.min(0,dx)-radius)),x1=Math.min(width-1,Math.ceil(ax+Math.max(0,dx)+radius));
  const y0=Math.max(0,Math.floor(ay+Math.min(0,dy)-radius)),y1=Math.min(height-1,Math.ceil(ay+Math.max(0,dy)+radius));
  const widen=type===3?.012:type===4?.006:0;
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
    const a=i+.5-ax,b=j+.5-ay,t=Math.max(0,Math.min(1,(a*dx+b*dy)/n));
    const d2=(a-dx*t)**2+(b-dy*t)**2;
    if(d2>=radius*radius)continue;
    const d=Math.max(0,Math.sqrt(d2)/scale-widen);
    const k=j*width+i;
    field[k]=Math.min(field[k],Math.round(255*d/.19));
  }
}
const get=i=>bytes.charCodeAt(i)|(bytes.charCodeAt(i+1)<<8);
for(let i=0;i<bytes.length;i+=9)paint(get(i),get(i+2),get(i+4),get(i+6),bytes.charCodeAt(i+8));
postMessage(field,[field.buffer]);
close();
