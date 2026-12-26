const field=new Uint8Array(width*height).fill(255);
const radius=.205*scale;
function paint(x,z,u,v,type){
  const ax=x*scale/unit,ay=z*scale/unit;
  const dx=(u-x)*scale/unit,dy=(v-z)*scale/unit,n=dx*dx+dy*dy;
  if(!n)return;
  const x0=Math.max(0,Math.floor(ax+Math.min(0,dx)-radius)),x1=Math.min(width-1,Math.ceil(ax+Math.max(0,dx)+radius));
  const y0=Math.max(0,Math.floor(ay+Math.min(0,dy)-radius)),y1=Math.min(height-1,Math.ceil(ay+Math.max(0,dy)+radius));
  const widen=type===3?.012:type===4?.006:type===6?-.022:0;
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
// The small streets whose houses stand nearer than this paint is wide (js/map3d/rowdata.js narrow, six to a letter in the order of the
// streets here), after the # of the address: painted some 3 m narrower on each side. Without them: every street of a class alike.
const [thin,isles,bored]=(self.location&&self.location.hash||'').slice(1).split('.'),A64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const lean=i=>!!(A64.indexOf(thin[i/6|0]||'A')>>i%6&1);
// and, after a point, the streets of Treasure Island and Yerba Buena (js/map3d/rowdata.js isles), as those above
if(isles)bytes+=atob(isles.replace(/-/g,'+').replace(/_/g,'/'));
// and, after another, the stretches of a street that run in a tunnel under other streets and their houses (js/map3d/fabric.js BORES): its number here and, in thousandths of its length, where it goes in and comes out. Not painted between
for(const q of bored?bored.split(','):[]){
  const [k,a,b]=q.split('-').map(Number),i=k*9,p=[0,2,4,6].map(o=>get(i+o)),at=t=>[Math.round(p[0]+(p[2]-p[0])*t/1000),Math.round(p[1]+(p[3]-p[1])*t/1000)];
  const seg=l=>l.map(v=>String.fromCharCode(v&255,v>>8)).join('')+bytes[i+8];
  bytes=bytes.slice(0,i)+seg([p[0],p[1],...at(a)])+bytes.slice(i+9)+seg([...at(b),p[2],p[3]]);
}
for(let i=0;i<bytes.length;i+=9)paint(get(i),get(i+2),get(i+4),get(i+6),bytes.charCodeAt(i+8)===5&&lean(i/9)?6:bytes.charCodeAt(i+8));
postMessage(field,[field.buffer]);
// The road paint, a second pass over the same centrelines (js/map3d/fabric.js streets reads it). Made only when asked for, by the worker's
// name: 'quiet' the big streets' lines alone, at half the field's size; 'full' the small streets' dashes and the crosswalks too, at its whole
// size (?m3d-marks). The field above can not carry it: a distance is a crease at the middle of the street, and a texel (1/40 of a unit) is
// wider than any line. A signed distance runs straight through 0 there, so it is read back exactly between texels, the large ones too. Two
// bytes a texel, of the nearest street: the signed distance across it (128: the middle, 127 steps to span), and a phase along it. Under .4: the
// corner (full: 0 in the crossing, up past a crosswalk to .4, .3 where a corner has none; quiet: 0). From .4: the dashes counted from the
// corner, .2 to each, up for three and down for three, so that it stays a straight slope over many texels, whatever their size (a wave
// from dash to dash would have only three of the large ones to itself). kind: at half the size of that, 160 on a big street, 255 on one of two
// roadways painted as one, 0 on the rest; 140, 220 and 40 the same where the street winds and has no dashes.
function roadPaint(full){
  const size=full?scale:scale/2,w0=full?width:width/2,h0=full?height:height/2,span=full?.09:.13;
  const ids=new Map(),NX=[],NZ=[],adj=[],E=[],seen=new Set();
  const node=(x,z)=>{const k=x*65536+z;let i=ids.get(k);if(i===undefined){ids.set(k,i=NX.length);NX.push(x/unit);NZ.push(z/unit);adj.push([]);}return i;};
  for(let i=0;i<bytes.length;i+=9){
    const a=node(get(i),get(i+2)),b=node(get(i+4),get(i+6)),k=Math.min(a,b)*1e6+Math.max(a,b);
    if(a===b||seen.has(k))continue;
    seen.add(k);adj[a].push(E.length);adj[b].push(E.length);E.push([a,b,bytes.charCodeAt(i+8)]);
  }
  // the streets from corner to corner
  const used=new Uint8Array(E.length),C=[],at=adj.map(()=>[]);
  for(let n0=0;n0<adj.length;n0++)if(adj[n0].length!==2)for(const e0 of adj[n0]){
    if(used[e0])continue;
    const P=[n0],S=[0];let e=e0,n=n0,type=9;
    for(;;){used[e]=1;type=Math.min(type,E[e][2]);const m=E[e][0]===n?E[e][1]:E[e][0];S.push(S[S.length-1]+Math.hypot(NX[m]-NX[n],NZ[m]-NZ[n]));P.push(m);n=m;if(adj[n].length!==2||n===n0)break;e=adj[n][0]===e?adj[n][1]:adj[n][0];if(used[e])break;}
    const c={P,S,L:S[S.length-1],type,s0:0,s1:0,w0:0,w1:0};at[n0].push([c,0]);at[n].push([c,1]);C.push(c);
  }
  // a street's heading as it leaves a corner, taken a little way out
  const point=(c,t)=>{let k=1;while(k<c.P.length-1&&c.S[k]<t)k++;const u=Math.max(0,Math.min(1,(t-c.S[k-1])/(c.S[k]-c.S[k-1]||1)));const a=c.P[k-1],b=c.P[k];return [NX[a]+(NX[b]-NX[a])*u,NZ[a]+(NZ[b]-NZ[a])*u];};
  const head=(c,e)=>{const n=e?c.P[c.P.length-1]:c.P[0],p=point(c,e?Math.max(0,c.L-.16):Math.min(c.L,.16)),x=p[0]-NX[n],z=p[1]-NZ[n],l=Math.hypot(x,z)||1;return [x/l,z/l];};
  const half=c=>.0605+(c.type===3?.012:c.type===4?.006:0);
  for(const c of C)if(full||c.type<=4)for(let e=0;e<2;e++){
    const n=e?c.P[c.P.length-1]:c.P[0],h=head(c,e);let back=0,busy=c.type<=4,arms=0,on=null,cross=false,sides=0;
    // the corner, with the ones a few steps from it (a street with two roadways, a jog): how far out this street is clear of the others
    const near=[n],off=[0];
    for(let q=0;q<near.length&&q<6;q++)for(const [o,oe] of at[near[q]]){if(o===c)continue;
      const far=oe?o.P[0]:o.P[o.P.length-1];
      if(o.L<.1&&!near.includes(far)){near.push(far);off.push(Math.max(0,(NX[far]-NX[n])*h[0]+(NZ[far]-NZ[n])*h[1]));continue;}
      if(o.L<.1)continue;
      arms++;if(o.type<=4)busy=true;
      const d=head(o,oe),cos=d[0]*h[0]+d[1]*h[1],sin=Math.abs(d[0]*h[1]-d[1]*h[0]);
      if(cos<-.9){if(o.type<=4&&(!on||o.L<on.L))on=o;continue;}
      if(cos>(c.type<=4&&o.type===c.type?.7:q?.9:2))continue;   // (the other roadway of the same street)
      if(cos<.9&&o.type<=4)cross=true;
      sides|=d[0]*h[1]-d[1]*h[0]>0?1:2;
      back=Math.max(back,off[q]+Math.min(.34,(half(o)+half(c)*Math.max(0,cos))/Math.max(.12,sin)));
    }
    if(back)back+=.012;
    // a big street's paint runs on past an alley (a small street that cuts its block short): crosswalks there would stand in a stack
    // (quiet: and past any small street that only ends there, on one side)
    const past=c.type<=4&&on&&!cross&&(c.L<.5||on.L<.5||!full&&sides<3);
    if(past)back=0;
    const walk=full&&arms>=2&&busy&&!past;
    if(e)c.on1=past;else c.on0=past;
    if(e){c.s1=back;c.w1=walk;}else{c.s0=back;c.w0=walk;}
  }
  // the two roadways of a big street, side by side. Close together they are one wide street here (their asphalt meets): it is painted
  // once, down the middle between them (mid), from the roadway on its west or north side; the other paints nothing (skip). Further apart: each on its own, no middle line (twin)
  const big=C.filter(c=>c.type<=4&&c.L>.1),cell=new Map(),ck=(x,z)=>Math.floor(x)*4096+Math.floor(z);
  for(const c of big)for(let t=.01;t<c.L;t+=.03){const p=point(c,t),k=ck(p[0],p[1]);if(!cell.has(k))cell.set(k,[]);cell.get(k).push([p[0],p[1],c]);}
  for(const c of big){
    const m=Math.max(2,Math.ceil(c.L/.05)),Q=[];let hit=0,sum=0,sgn=0;
    for(let i=0;i<=m;i++){const t=c.L*i/m,p=point(c,t),q=point(c,Math.min(c.L,t+.03)),r=point(c,Math.max(0,t-.03)),l=Math.hypot(q[0]-r[0],q[1]-r[1])||1,nx=(q[1]-r[1])/l,nz=(r[0]-q[0])/l;let off=0,near=.04;
      for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const o of cell.get(ck(p[0]+a,p[1]+b))||[]){if(o[2]===c)continue;const x=o[0]-p[0],z=o[1]-p[1],w=x*nx+z*nz,u=Math.abs(x*nz-z*nx);if(Math.abs(w)<.2&&Math.abs(w)>.015&&u<near){near=u;off=w;}}
      if(off){hit++;sum+=Math.abs(off);sgn+=off*(nx+nz*.5>0?1:-1);}
      Q.push([p[0],p[1],t,off,nx,nz]);}
    // (quiet: a stretch that lies partly over another by a junction paints nothing: the two would cut each other's lines to pieces)
    if(hit<(m+1)*.6){if(!full&&hit>(m+1)*.15)c.skip=true;continue;}
    c.twin=true;if(sum/hit>.115)continue;
    if(sgn<0){c.skip=true;continue;}
    // The middle is measured from the step nearest the usual distance out to both ends, as long as the distance changes slowly. By a corner the
    // two roadways may run together into one point, or a street that crosses is taken for the partner: the line would kink there. Between
    // two good steps, and on past the last one, it is drawn straight.
    const O=Q.map(q=>q[3]),usual=O.filter(o=>o).sort((a,b)=>a-b)[hit>>1],good=[];let i0=0;
    for(let i=1;i<=m;i++)if(Math.abs(O[i]-usual)<Math.abs(O[i0]-usual))i0=i;
    for(const d of [-1,1])for(let i=i0,g=i0;i>=0&&i<=m;i+=d)if(O[i]&&Math.abs(O[i]-O[g])<=Math.min(.03,.01*Math.abs(i-g))){good[i]=[Q[i][0]+Q[i][4]*O[i]/2,Q[i][1]+Q[i][5]*O[i]/2];g=i;}
    const G=Object.keys(good).map(Number);
    if(G.length<2){c.twin=false;continue;}
    c.mid=Q.map((q,i)=>{let k=1;while(k<G.length-1&&G[k]<i)k++;
      const a=G[i>G[k]?Math.max(0,k-2):k-1],b=i<G[k-1]?G[Math.min(G.length-1,k+1)]:G[k],u=(i-a)/(b-a);
      return [good[a][0]+(good[b][0]-good[a][0])*u,good[a][1]+(good[b][1]-good[a][1])*u,q[2]];});
  }
  const marks=new Uint8Array(w0*h0*2),kind=new Uint8Array(w0*h0/4),best=new Uint16Array(w0*h0).fill(65535),R=(full?.115:.125)*size,none=full?.3:0;
  for(let k=0;k<marks.length;k+=2)marks[k]=255;
  const RISE=.15,PER=.17;
  for(const c of C){
    if(c.skip||!full&&c.type>4)continue;
    // (quiet: a stretch with room for one dash alone, cut off at both ends, gets nothing: it reads as a scrap, not as a line)
    const z0=c.on0?0:c.w0?.1:.025,z1=c.on1?0:c.w1?.1:.025,room=c.L-c.s0-c.s1-z0-z1,n=room>(full||c.on0||c.on1?.1:.25)?Math.max(1,Math.round(room/PER)):0,show=c.L-c.s0-c.s1>.1;
    const solid=c.type<=4&&(!c.twin||c.mid),line=c.mid||c.P.map((n,i)=>[NX[n],NZ[n],c.S[i]]),lead=(c.mid?0:solid?.015:.03)*size;
    // where a street winds, a straight dash would come out bent: its middle line runs on, the dashes there are left out
    const spot=t=>{if(!c.mid)return point(c,t);const f=Math.max(0,Math.min(1,t/c.L))*(c.mid.length-1),i=Math.min(c.mid.length-2,Math.floor(f)),a=c.mid[i],b=c.mid[i+1];return [a[0]+(b[0]-a[0])*(f-i),a[1]+(b[1]-a[1])*(f-i)];};
    const bent=[];if(!full)for(let i=0;i<n;i++){const t=c.s0+z0+(i+.5)*room/n,a=spot(Math.max(0,t-.12)),b=spot(t),d=spot(Math.min(c.L,t+.12)),x=b[0]-a[0],z=b[1]-a[1],u=d[0]-b[0],v=d[1]-b[1];bent.push(x*u+z*v<.97*Math.hypot(x,z)*Math.hypot(u,v));}
    const winds=t=>{if(!n)return false;const i=Math.max(0,Math.min(n-1,Math.floor((t-c.s0-z0)/room*n)));return bent[i]||bent[i-1]||bent[i+1];};
    const phase=t=>{
      if(!show)return c.w0||c.w1?0:none;
      const a=t-c.s0,b=c.L-t-c.s1,near=a<b,u=near?a:b,w=near?c.w0:c.w1,z=near?z0:z1;
      if(u<z)return w?Math.max(0,Math.min(n?.4:.36,.4*(u+RISE-z)/RISE)):none;
      if(!n)return full?.36:0;
      const f=Math.max(0,Math.min(n,(a-z0)/room*n)),q=Math.min(f,n-f)%6;
      return .4+.2*Math.min(q,6-q);
    };
    const pa=line[0],pb=line[line.length-1],way=pb[0]-pa[0]+(pb[1]-pa[1])*.37<0?-1:1;   // (one sense for a whole street, whichever way each block of it was drawn: the sign does not flip where two meet)
    for(let i=1;i<line.length;i++){
      const p0=line[i-1],p1=line[i],ax=p0[0]*size,ay=p0[1]*size,dx=p1[0]*size-ax,dy=p1[1]*size-ay,n2=dx*dx+dy*dy;
      if(!n2)continue;
      const x0=Math.max(0,Math.floor(ax+Math.min(0,dx)-R)),x1=Math.min(w0-1,Math.ceil(ax+Math.max(0,dx)+R)),y0=Math.max(0,Math.floor(ay+Math.min(0,dy)-R)),y1=Math.min(h0-1,Math.ceil(ay+Math.max(0,dy)+R));
      for(let j=y0;j<=y1;j++)for(let q=x0;q<=x1;q++){
        const a=q+.5-ax,b=j+.5-ay,t=Math.max(0,Math.min(1,(a*dx+b*dy)/n2)),d=Math.hypot(a-dx*t,b-dy*t);
        if(d>=R)continue;
        const k=j*w0+q,v=(d+lead)/(R+.03*size)*65000;   // (a wide street claims its whole roadway)
        if(v>=best[k])continue;
        best[k]=v;const side=a*dy-b*dx<0?-way:way;
        marks[k*2]=Math.max(0,Math.min(255,Math.round(128+side*d/size/span*127)));
        const at=p0[2]+(p1[2]-p0[2])*t;marks[k*2+1]=Math.round(255*phase(at));
        if(d<(c.mid?.1:.075)*size)kind[(j>>1)*(w0/2)+(q>>1)]=winds(at)?c.mid?220:solid?140:40:c.mid?255:solid?160:0;
      }
    }
  }
  postMessage({marks,kind},[marks.buffer,kind.buffer]);
}
if(self.name)roadPaint(self.name==='full');
close();
