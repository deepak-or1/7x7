// Instanced trees for the painted map. Both silhouettes share a topology and a draw call.
// A tree's tint seed also selects its habit, aspect and rotation, including in the shadow pass.
(function () {
  const mix = .19;   // proportion of conifers
  const attrs = ['position', 'normal', 'aFir', 'aFirNormal'];
  // A tree's shadow starts at its trunk. The map's shadows leave out whatever stands nearer to what it shades than a set share of the light's
  // whole depth (key.shadow.bias, js/map3d.js), 9 to 15 m along the light: the lower 8 m of a tree threw none, and on a slope that falls away
  // from the sun what was left of its shadow lay a tree's height off. In the shadow pass alone a tree stands that much nearer the light at its
  // foot, less by .72 of the way from there down to level ground for what is higher, so its crown does not darken itself; and higher by the
  // step the ground is read off its own surface (key.shadow.normalBias: U.uTrNb, js/map3d.js). ?m3d-sfglitch=old: as it was
  const SFG = !/[?&]m3d-sfglitch=old(?:&|$)/.test(location.search), BIAS = 0.0006, U = {uTrNb: {value: 0}};

  // small: the trees between the rows of houses, seen from above and a few metres tall: a crown and a smaller one beside it, open underneath, on a plain trunk, 22 triangles where the others have 64; and after
  // them in the index the same tree as it is seen from far off, one crown of 5 triangles (userData.near, how many numbers of the index are the first; js/map3d/fabric.js wood draws the first, a chunk of it the others)
  function geometry(THREE, park, small) {
    const p = [], n = [], fir = [], fn = [], indices = []; let n0 = 0;
    const vertex = (a,b,shade) => {
      p.push(...a[0]); n.push(...a[1]); fir.push(...b[0],shade); fn.push(...b[1]);
      return p.length / 3 - 1;
    };
    // Three-sided bole and two tapering forks. Keep the root below the surface on slopes.
    function stem(start, end, radius, tip, fork) {
      const k = p.length / 3;
      for (let j = 0; j < 3; j++) {
        const a = j * Math.PI * 2/3, x = Math.cos(a), z = Math.sin(a);
        const point = ([u,y,v],r,thin) => [[u*thin+r*x,y,v*thin+r*z],[x,0,z]];
        vertex(point(start,radius,1),point(start,radius,.33),-1);
        if (!fork) vertex(point(end,tip,1),point(end,tip,.33),-1);
      }
      if (fork) vertex([end,[0,1,0]],[[end[0]*.33,end[1],end[2]*.33],[0,1,0]],-1);
      for (let j=0;j<3;j++) {
        const i=k+j*(fork?1:2), next=k+(j+1)%3*(fork?1:2);
        if (fork) indices.push(i,k+3,next);
        else indices.push(i,i+1,next,next,i+1,next+1);
      }
    }
    if (small) stem([0,-.12,0],[.03,.86,.01],.14,0,true);
    else {
      stem([0,-.12,0],[.05,.76,.02],.125,.044,false);
      stem([.018,.20,0],[-.57,.55,-.07],.084,0,true);
      stem([.018,.23,0],[.55,.59,.08],.076,0,true);
    }

    // Each crown is a staggered pair of rings closed at the poles. The normals describe
    // a curved envelope so neighboring leaves can share a highlight across a low-poly edge.
    function crown(sides, oak, pine, phase, tone, rings=2) {
      function point([x,y,z,w,h,d], band, j, conifer) {
        const a=(j+band*.39)*2*Math.PI/sides+phase;
        const u=Math.cos(a),v=Math.sin(a);
        const lobe=1+.091*Math.sin(5*a+phase)+.051*Math.cos(a*3+2);
        const rho=(conifer?[0,1,.58,0]:[0,.91,.80,0])[band]*lobe;
        const dy=(conifer?[-1,-.58,.12,1]:[-1,-.485,.49,1])[band];
        const ripple=rho*(.155*Math.sin(a*3+phase)+.088*u);
        const normalY=conifer?[-1,-.33,.56,1][band]:dy;
        const r=Math.sqrt(1-normalY*normalY);
        return [[x+w*rho*u,y+h*(dy+ripple),z+d*rho*v],[r*u,normalY,r*v]];
      }
      const add=(band,j)=>vertex(point(oak,band,j,false),point(pine,band,j,true),tone);
      const root=small?-1:add(0,0);
      for(let band=1;band<=rings;band++)for(let j=0;j<sides;j++)add(band,j);
      const peak=add(3,0);
      for(let j=0;j<sides;j++){
        const i=peak-rings*sides+j, k=peak-rings*sides+(j+1)%sides;
        if(!small)indices.push(root,i,k);
        if(rings<2)indices.push(i,peak,k);
        else indices.push(i,i+sides,k, k,i+sides,k+sides, i+sides,peak,k+sides);
      }
    }
    if (small) {
      crown(5,[-.10,.70,-.04,.86,.31,.80],[0,.42,0,.92,.22,.88],.27,1.05);
      crown(4,[.40,.55,.16,.62,.24,.62],[-.02,.74,0,.64,.26,.62],1.71,.88,1);
      n0=indices.length;
      crown(5,[.02,.66,0,1.04,.40,.98],[0,.52,0,.84,.46,.82],.27,1,1);
    } else {
    crown(5,[.045,.752,.02,.798,.28,.745],[0,.408,0,.93,.201,.89],.27,1.05);
    crown(4,[-.438,.523,-.09,.666,.25,.66],[.03,.596,0,.785,.219,.77],.64,.81);
    crown(4,[.476,.59,.135,.634,.254,.673],[-.03,.75,0,.632,.254,.62],1.71,.91);
    }
    if (park) crown(4,[.012,.475,.405,.714,.231,.59],[0,.854,0,.417,.265,.41],3.4,.74);
    const geo = new THREE.BufferGeometry();
    for(const [i,data] of [p,n,fir,fn].entries()) geo.setAttribute(attrs[i],new THREE.Float32BufferAttribute(data,i===2?4:3));
    if (small) geo.userData.near = n0;
    return geo.setIndex(indices);
  }

  // A small repeating value study. The green channel holds the light edge of each spray.
  // Mips collapse small strokes to a wash in the distance. Build it only once per map.
  let leaves;
  function leafTexture(THREE) {
    if (leaves) return leaves;
    let seed = 32019;
    const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const g=canvas.getContext('2d');
    g.fillStyle='#680000';
    g.fillRect(0,0,128,128);
    function stroke(x,y,w,h,angle,v,rim) {
      g.fillStyle='rgb('+v+','+rim+',0)';
      const u=(x+128)%128,b=(y+128)%128;
      for(let j=b>128-w? -1:0; j<=(b<w?1:0); j++)
        for(let i=u>128-w? -1:0; i<=(u<w?1:0); i++){
          g.beginPath();
          g.ellipse(u+i*128,b+j*128,w,h,angle,0,Math.PI*2);
          g.fill();
        }
    }
    for (let k=0;k<95;k++) {
      const x=rand()*128,y=rand()*128,w=7+rand()*11,key=rand()*74;
      stroke(x,y,w,w*.63,-.26,48+key,0);
      for (let j=0; j<21; j++) {
        const dx=rand()*2-1, v=(j/20-.46)*Math.sqrt(1-dx*dx);
        const hi=key+51+112*(v+.45)+rand()*30;
        const edge=hi>184 && v>.18 ? 70+rand()*180 : 0;
        stroke(x+dx*w,y-w*(v*1.25+dx*.22),1.6+rand()*3.1,.75+rand()*1.62,-.77+rand()*.93,hi,edge);
      }
    }
    leaves=new THREE.CanvasTexture(canvas);
    leaves.wrapS=leaves.wrapT=THREE.RepeatWrapping;
    return leaves;
  }

  // small: the trees between the rows (geometry). From far off those of the yards are drawn a little larger than life, or their green would be lost under a pixel, and those of the streets (less
  // than .0358 across) shrink away, to nothing where a unit is 40 pixels and less. A tree has the first shape where a unit is 170 pixels and more, else the second: the other of the two is nothing there (uEye: where the camera is, and how many pixels a unit is one unit from it)
  function configure(THREE,material,depth,head,uniforms,park,small) {
    material.defines = {...material.defines, PAINT_FOLIAGE: 1};
    const header = head + '\nattribute vec4 aFir; attribute vec3 aFirNormal;\n' + (small ? 'uniform vec4 uEye;\n' : '');
    const place = park ? `
      float growth = pkGrow(); vec4 pl = pkPlace();
      vec3 origin = aT.xyz; float width = aT.w, height = aU.x, seed = fract(aU.z);
      growth = growth*growth*(3.-2.*growth);
    ` : `
      float growth = fabGrow(aPos.xz); vec4 pl = fabPlace();
      vec3 origin = aPos.xyz; float width = aPos.w, height = 1.89, seed = aInfo.y;${small ? `
      float fine = uEye.w / max(distance(origin, uEye.xyz), .5); if ((abs(aFir.w - 1.) < .001) == (fine > 170.)) width = 0.; width *= width < .0358 ? smoothstep(40., 54., fine) : 1. + .45 * (1. - smoothstep(16., 44., fine));` : ''}
    `;
    const shape = place + `
      float treeKey = fract(seed*31.67), lean = fract(seed*17.51)-.5;
      float shapeKey = fract(seed*77.31);
      float conifer = 1.-step(${(mix*(park?1:.5)).toFixed(3)},shapeKey);
      float taper = conifer*(.83+.17*fract(seed*4.92));
      vec2 dir = normalize(fract(seed*vec2(22.87,46.47))-.4999);
      mat2 turn = mat2(dir.x,dir.y,-dir.y,dir.x);
      vec3 local = mix(position,aFir.xyz,taper);
      local.xz *= mix(1.,1.+.25*(.65-local.y),step(.73,shapeKey));
      local.x += lean * local.y * (.55-.4*conifer);
      local.xz = turn * local.xz * ((.90+.23*treeKey)*(1.-.22*conifer));
      local.y *= height*(1.03-.28*lean+.38*conifer);
      vec3 transformed = origin + vec3(0.,pl.w,0.) + local * width * growth * step(.02,growth);
    `;
    const finish = `
      vec3 objectNormal = mix(normal,aFirNormal,taper);
      objectNormal.xz = turn * objectNormal.xz;
      vec3 leaf = ${park ? 'mix(uTreeA,uTreeB,seed)' : 'mix(pl.rgb,uTree,uTreeK)*mix(vec3(.7,.88,.85),vec3(2.3,1.32,.59),seed)'};
      ${park ? 'if(floor(aU.z)==1.) leaf=mix(uPkWood,leaf,.54); else if(floor(aU.z)==4.) leaf=mix(uPkWood,uTreeA,.3)*.9;' : ''}
      leaf = mix(leaf,${park?'uPkWood':'uTree*.8'},.8*conifer);
      float face = smoothstep(-.67,.96,objectNormal.y);
      vec3 tint = mix(vec3(.37,.66,1.16),vec3(1.83,1.39,.75),face);
      vLeaf = leaf*tint*max(aFir.w,0.)*(.77+.53*fract(seed*14.43));
      if(aFir.w<0.) vLeaf=mix(vec3(.108,.055,.031),vec3(.205,.109,.047),treeKey)*(1.-.86*m3dS.x);
    `;
    for (const [mat,isDepth] of [[material,false],[depth,true]]) {
      mat.customProgramCacheKey = ()=>'paint-grove-'+park+'-'+isDepth+(small?'-s':'');
      mat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms,uniforms);
        if (isDepth && SFG) { shader.uniforms.uTrNb = U.uTrNb;
          shader.vertexShader = 'uniform float uTrNb;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      float trUp = (modelMatrix * vec4(0.,1.,0.,0.)).y, trH = max(transformed.y - origin.y - pl.w, 0.) * trUp;
      transformed.y += uTrNb / trUp;
      #include <project_vertex>
      gl_Position.z += min(-projectionMatrix[2][2] * trH * .72 / max(viewMatrix[1][2], .2) - ${(2*BIAS).toFixed(4)}, 0.);`); }
        if (!isDepth) shader.uniforms.uLeafMap = {value:leafTexture(THREE)};
        const varying='\nvarying vec3 vLeaf;\n';
        const decl = isDepth?'':varying+(park?'uniform vec3 uTreeA; uniform vec3 uTreeB; uniform vec3 uPkWood;\n':'uniform vec3 uTree; uniform float uTreeK;\n');
        shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>'+header+decl);
        if (isDepth) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',shape);
        else {
          shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>',shape+finish).replace('#include <begin_vertex>','');
          shader.fragmentShader = varying+shader.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=vLeaf;');
        }
      };
    }
  }
  window.M3D.grove={geometry,configure,attrs,U};
})();
