// A small 3D engine that draws like a pen: flat inks, and black strokes that thicken where it is dark.
// Ink(canvas) returns the comic's 3D scenes, or null when the browser has no WebGL2 (the page then shows plain pictures).
function Ink(cv) {
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform mat4 vp, m; uniform vec3 eye, lit, sky, tint; uniform vec2 res; uniform float px, fat, flood, open, shut, gloom, time, amount; uniform int kind, item; uniform vec4 box;
uniform sampler2D grain, art, heat;
const vec3 PAPER=vec3(246,239,223)/255., INK=vec3(11,8,8)/255., RED=vec3(220,18,25)/255., DEEP=vec3(118,12,22)/255.;
float noise(vec2 p){ return texture(grain,(p+.5)/256.).r; }`;
  const VS = HEAD + `
in vec3 p, n, t; out vec3 W, N, T;
void main(){
  T=t; N=n; W=p;
  if(kind>5){ gl_Position=vec4(p.xy*2.-1.,.99999,1); return; }                     // these fill the screen
  vec4 w=m*vec4(p,1); W=w.xyz; N=mat3(m)*n; gl_Position=vp*w;
  if(fat>0.){ gl_Position.xy+=normalize((vp*vec4(N,0)).xy*res+1e-5)*fat*2./res*gl_Position.w; gl_Position.z+=.002*gl_Position.w; }
}`;
  const FS = HEAD + `
in vec3 W, N, T; out vec4 o;
float line(float x, float half_, float aa){ return clamp((half_-abs(fract(x)-.5))/aa+.5,0.,1.)*min(half_/aa*2.,1.); }
float hatch(vec2 uv, float dark, float brk){                                       // strokes run along v and join up where it is dark
  float w=fwidth(uv.x)+1e-6; uv.x+=(noise(vec2(uv.x*9.,uv.y*1.3))-.5)*.012;
  float o=-log2(w*px), f=fract(o), n=exp2(floor(o)), x=uv.x*n, loose=.9*(1.-smoothstep(.8,1.15,dark))*step(.02,dark);
  float a=clamp(dark+(noise(vec2(floor(x)/n*97.,uv.y*brk))-.5)*loose,0.,1.), b=clamp(dark+(noise(vec2((floor(x+.5)-.5)/n*97.,uv.y*brk))-.5)*loose,0.,1.);
  return max(line(x,a*.5*mix(1.,.5,f),w*n), line(x+.5,b*.25*f,w*n)); }
vec2 cell(vec2 p){ vec2 i=floor(p); float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=i+vec2(x,y), c=g+.5+.84*(texture(grain,(g+.5)/256.).rg-.5); float d=distance(p,c); if(d<a){b=a;a=d;}else if(d<b)b=d; }
  return vec2(a,b); }
float bars(float dark){ float x=gl_FragCoord.x/px; return clamp((clamp(dark,0.,1.25)*.5-abs(fract(x)-.5))*px*.8+.5,0.,1.)*step(.001,dark); }
vec3 page(vec3 c){                                                                 // ink swallows the paper, then the scene shows through it; shut brings it back from above
  if(open>=2.&&flood>=2.&&shut<=0.) return c;
  vec2 q=gl_FragCoord.xy/res.y; float i=floor(gl_FragCoord.x/px);
  float g=noise(vec2(q.x*5.,3.))*.55+noise(vec2(q.x*19.,q.y*2.))*.3+noise(vec2(i*7.3,11.))*.35;
  c=mix(c,INK,bars((shut*2.4-1.+q.y-g)*1.2));
  return mix(PAPER,mix(INK,c,bars((open*2.4-q.y-g)*1.7)),bars((flood*2.4-q.y-g)*1.2)); }
void main(){
  if(fat>0.){ o=vec4(page(INK),1); return; }
  vec3 c=lit; float d=length(W-eye), see=1.; vec2 q=gl_FragCoord.xy/res.y;
  if(kind==0){                                                                     // ice crystals: flat facets with a crease between them
    vec3 F=normalize(cross(dFdx(W),dFdy(W)));
    float catchL=dot(F,normalize(vec3(-W.x*.8,2.-W.y*.2,5.))), face=noise(vec2(floor(T.x)*7.+T.z*251.,T.z*97.));
    float dark=.6-catchL*.9+(face-.5)*.75+(max(0.,abs(W.x)-2.5)*.08+smoothstep(4.2,8.5,W.y)*1.15)*gloom-smoothstep(8.,36.,d)*.4+smoothstep(10.,2.,d)*.34*gloom;
    float w=fwidth(T.x), e=abs(fract(T.x+.5)-.5), crease=1.-smoothstep(w*.8,w*1.8,e-w*noise(vec2(T.x,W.y*3.)));
    float k=fract(T.x*.31+W.y*(.16+T.z*.2)+T.z*9.+noise(vec2(W.y*2.,T.x*3.))*.05)-.5, crack=(1.-smoothstep(0.,fwidth(k)*1.3,abs(k)))*step(.6,noise(vec2(T.x*1.3+T.z*60.,W.y*.9)));
    c=mix(lit,INK,max(max(crease,crack),hatch(vec2(T.x*.16+T.z,W.y),dark,1.3)));
  } else if(kind==1){                                                              // cracked floor
    vec2 e=cell(W.xz*vec2(.62,.4)); float l=e.y-e.x, w=fwidth(l), crack=1.-smoothstep(.035-w,.035+w,l);
    float dark=(abs(W.x)*.16+noise(W.xz*.6)*.35-.33)*gloom;
    c=mix(lit,INK,max(crack*(1.-smoothstep(16.,36.,d)),hatch(vec2(W.x*.5+W.z*.02,W.z*.5),dark,1.2)));
  } else if(kind==2){                                                              // an ice slab: bare top, sides ruled with wavy lines
    vec3 M=normalize(N); vec2 e=cell(W.xz*.9+3.); float l=e.y-e.x;
    if(M.y>.5) c=mix(PAPER,INK,max((1.-smoothstep(.0,fwidth(l)*1.6,l))*step(.5,noise(W.xz*2.+9.)),hatch(vec2(W.x*.4,W.z*2.),smoothstep(.96,.8,length((W.xz-box.xy-vec2(.16,-.04))*vec2(1.,1.15)))*box.z*.7,3.)));
    else c=mix(PAPER,INK,hatch(vec2((W.x+W.z)*.55,W.y*1.5),.3-T.y*.45+(abs(M.x)>.5?.3:0.)+noise(vec2(W.x*1.7,3.))*.3-.15,2.));
  } else if(kind==3){                                                              // a tub, wearing its real label
    vec3 M=normalize(N); float light=dot(M,normalize(vec3(-.5,.3,.82))), v=T.y, u=(T.x-.5)*1.8+.5;
    vec3 a=texture(art,vec2(clamp(u,.002,.998),(float(item)+clamp(1.-v,.004,.996))/3.)).rgb;
    c=T.z>.5||v<0.||v>1.?tint:a;
    float black=1.-smoothstep(.1,.35,c.r), rib=T.z>.5?.28:0.;
    c=mix(c,INK,hatch(vec2(T.x*1.3,W.y*2.),.46-light*1.05,2.)*(1.-black));
    c=mix(c,PAPER,hatch(vec2(T.x*1.3,W.y*2.),(light-.83)*1.5+rib*step(.2,light)*.5,2.)*black);
  } else if(kind==4){                                                              // a drawn flame, flat colour with a black edge
    float t=floor(time*12.)/12.; vec2 f=vec2(T.x*2.-1.,T.y); f.x*=1.22-.3*smoothstep(0.,.22,f.y); f.x+=sin(f.y*5.-t*6.+float(item)*2.)*.13*f.y;
    float peak=abs(fract(f.x*1.6+.5+.2*sin(t*3.+f.y*2.))-.5)*2.; float s=pow(max(0.,1.-f.x*f.x),.8)*(.46+.5*(1.-peak)*(1.-.5*abs(f.x))+.12*noise(vec2(f.x*9.+40.,t*9.)))-f.y;
    float e=s/fwidth(s); see=clamp(e+.5,0.,1.); c=e<px*.5?INK:s>.36-.1*peak?mix(tint,PAPER,.8):tint;
  } else if(kind==6){                                                              // what is behind the hall
    c=mix(sky,INK,bars((q.y-.62+noise(vec2(floor(gl_FragCoord.x/px)*.37,q.y*6.))*.12)*5.*gloom));
  } else if(kind==7){                                                              // the wall of ice with something behind it
    vec2 s=vec2(q.x+q.y*.22,q.y*.45), e=cell(s*2.6+4.); float l=e.y-e.x, w=fwidth(l);
    float face=noise(floor(s*2.6)+20.), crack=1.-smoothstep(.02-w,.02+w,l-.03*noise(s*40.));
    float dark=noise(s*vec2(3.,2.)+3.)*.9-.28+length(q-vec2(res.x/res.y*.5,.5))*.3;
    c=mix(DEEP,INK,max(crack,hatch(vec2(s.x*1.3,q.y*3.),dark,2.4)));
    vec2 hp=texture(heat,gl_FragCoord.xy/res).rg; float rough=(noise(q*9.)*.6+noise(q*34.)*.4-.5)*.75;
    float bare=hp.g+rough*smoothstep(0.,.2,hp.g), hot=hp.r+rough*.8;
    vec2 a=(gl_FragCoord.xy-box.xy)/box.zw; vec4 k=texture(art,vec2(a.x,1.-a.y)); if(a.x<0.||a.x>1.||a.y<0.||a.y>1.) k=vec4(0);
    vec3 seen=mix(mix(RED,INK,crack*.8),k.rgb/max(k.a,.01),k.a);
    c=mix(c,k.a>.5&&a.y>.42&&k.r>k.g*2.5?RED:c,amount);                          // its eyes glow through the ice
    if(bare>.42) c=bare<.47?INK:seen;
    if(hot>.62&&k.a<.5) c=hot>.95?vec3(1.,.42,.4):vec3(1.,.16,.16);
  } else if(kind==8){                                                              // dripping ink behind the tubs
    float x=gl_FragCoord.x/px+noise(vec2(gl_FragCoord.x/px*.4,q.y*9.))*1.1, i=floor(x), y=(q.y-amount);
    float dark=.3-y*1.5+noise(vec2(i*5.3,q.y*4.))*.5-.2+noise(vec2(q.x*4.,1.))*.35;
    c=mix(PAPER,INK,clamp((clamp(dark,.12,1.)*.5-abs(fract(x)-.5))*px*.6+.5,0.,1.));
  } else if(kind==9){                                                              // a beam of light, brushed across black paper
    float t=floor(time*12.)/12., y=q.y, k=min(1.,res.x/res.y*.75), x=abs(q.x-res.x/res.y*.5)/k, side=q.x>res.x/res.y*.5?31.:0., row=gl_FragCoord.y/px*1.1+x*x*9.*(y-.35)+noise(vec2(q.x*6.,y*9.))*2., r=floor(row);
    float wide=amount*(.36+.07*sin(y*5.+1.)+.6*pow(1.-y,5.))+(noise(vec2(r*.23+side,4.+t))-.5)*.16*amount;
    float light=(wide-x)*7./max(amount,.2)+noise(vec2(r*3.7+side,t*5.))*1.5*amount-.1+step(.93,noise(vec2(q.x*2.5-t,r*9.1+side)))*step(x,wide+.5*amount)*.5;
    c=mix(INK,PAPER,clamp((clamp(light,0.,1.)*.5-abs(fract(row)-.5))*px*.8+.5,0.,1.)*step(.001,light));
  }
  o=vec4(page(c),see);
}`;
  const shader = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  ['p', 'n', 't'].forEach((a, i) => gl.bindAttribLocation(prog, i, a));
  gl.linkProgram(prog); gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const at = {}, set = (type, name, ...v) => gl['uniform' + type](at[name] ??= gl.getUniformLocation(prog, name), ...v);

  // ---------- Textures: random grain, the pictures, and where the hand has been ----------
  const texture = (unit, wrap) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    return t;
  };
  let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
  texture(0, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 256, 256, 0, gl.RG, gl.UNSIGNED_BYTE, Uint8Array.from({ length: 131072 }, () => rnd(0, 256)));
  const GW = 96, GH = 96, marks = new Float32Array(GW * GH * 2), bytes = new Uint8Array(GW * GH * 2);
  texture(2, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, GW, GH, 0, gl.RG, gl.UNSIGNED_BYTE, bytes);
  ['grain', 'art', 'heat'].forEach((n, i) => set('1i', n, i));
  const pictures = {};
  function picture(url) {                                       // loads once; until then the scene draws without it
    const p = pictures[url] ??= (() => {
      const t = texture(1, gl.CLAMP_TO_EDGE), img = new Image();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      img.onload = () => {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const sharp = gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        dispatchEvent(new Event('ink'));
      };
      img.src = url; return t;
    })();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, p);
  }

  // ---------- Shapes ----------
  const TAU = Math.PI * 2, shape = () => ({ p: [], n: [], t: [], i: [] });
  function upload(s) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    [s.p, s.n, s.t].forEach((d, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(s.i), gl.STATIC_DRAW);
    return { vao, n: s.i.length };
  }
  const tie = (s, b, cols, rows) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = b + j * (cols + 1) + i, c = a + cols + 1; s.i.push(a, a + 1, c, c, a + 1, c + 1); } };
  const PILLAR = [[0, 1.1], [0.04, 1], [0.96, 0.9], [1, 1.05]], SPIKE = [[0, 1.05], [0.04, 1], [0.8, 0.88], [1, 0.02]], HANG = [[0, 0.02], [0.24, 0.9], [0.96, 1], [1, 1]],
    BLOCK = [[0, 1.12], [0.75, 1], [1, 0.95], [1, 0]], ROCK = [[0, 0.02], [0.3, 1], [0.72, 0.85], [1, 0.02]];
  function shard(s, x, z, r, y0, y1, lx, lz, rings, sides = 6) {                                                   // one crystal, leaning (lx, lz)
    const turn = rnd(0, 6), cut = Array.from({ length: sides }, () => rnd(0.82, 1.16)), id = rnd(), h = y1 - y0, b = s.p.length / 3;
    for (const [v, k] of rings) for (let i = 0; i <= sides; i++) {
      const a = -(turn + i / sides * TAU), q = r * k * cut[i % sides];
      s.p.push(x + Math.cos(a) * q + lx * v * h, y0 + v * h + (v && v < 1 ? (cut[(i + 2) % sides] - 1) * r : 0), z + Math.sin(a) * q + lz * v * h);
      s.n.push(Math.cos(a), k < 0.1 ? (v ? 1 : -1) : 0, Math.sin(a)); s.t.push(i, v, id);
    }
    tie(s, b, sides, rings.length - 1);
  }
  const cave = shape(), hang = shape(), field = shape();
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) for (const row of [0, 1]) {
    const x = s * ([3.1, 6.9][row] + rnd(-0.25, 0.35)), z = -1.5 - i * 4.3 - row * 2 + rnd(-0.5, 0.5), big = [1, 1.35][row];
    shard(cave, x, z, rnd(0.55, 0.75) * big, -0.2, 11, s * rnd(0, 0.05), rnd(-0.03, 0.03), PILLAR, 7);
    shard(cave, x + s * rnd(0.5, 0.8), z + rnd(-0.7, 0.7), rnd(0.35, 0.5) * big, -0.2, rnd(4, 8), s * rnd(0.04, 0.14), rnd(-0.06, 0.06), SPIKE);
    for (let k = 0; k < 4; k++) { const a = rnd(0, TAU), l = rnd(0.12, 0.4); shard(cave, x + Math.cos(a) * 0.7 * big, z + Math.sin(a) * 0.7 * big, rnd(0.16, 0.34), -0.15, rnd(0.6, 2.1), Math.cos(a) * l, Math.sin(a) * l, SPIKE, 5); }
    for (let k = 0; k < 4; k++) shard(hang, x - s * rnd(-1.6, 2.2), z + rnd(-1.8, 1.8), rnd(0.12, 0.34), rnd(4.6, 7.2), 11, 0, 0, HANG, 5);
    for (let k = 0; k < 6; k++) shard(field, x + s * rnd(-0.6, 1.5), z + rnd(-1.9, 1.9), rnd(0.2, 0.75) * big, -0.2, rnd(0.8, 3.4) * (k ? 1 : 2.1) * big, s * rnd(-0.05, 0.3), rnd(-0.12, 0.12), SPIKE);
  }
  for (let i = 0; i < 46; i++) shard(field, (i - 22.5) * 1.9 + rnd(-0.6, 0.6), rnd(-46, -40), rnd(0.8, 1.9), -0.3, rnd(1.6, 4.5) + (Math.abs(i - 22.5) > 4 ? rnd(0, 5) : 0), rnd(-0.12, 0.12), 0, SPIKE, 5);
  shard(cave, 0, -33, 2.1, 0, 1.05, 0, 0, BLOCK, 9);
  const rock = shape(); shard(rock, 0, 0, 0.5, -0.6, 0.6, 0, 0, ROCK, 5);
  const stone = shape(); shard(stone, 0, 0, 1.75, -0.6, 2, 0, 0, BLOCK, 11);
  for (let i = 0; i < 17; i++) { const a = i * 0.41 - 0.35, l = rnd(0.1, 0.35); shard(stone, Math.cos(a) * 1.9, Math.sin(a) * 1.7, rnd(0.22, 0.45), -0.6, rnd(0.3, 1.5), Math.cos(a) * l, Math.sin(a) * l, SPIKE, 5); }
  const quad = shape(); quad.p.push(0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0); for (let i = 0; i < 4; i++) { quad.n.push(0, 0, 1); quad.t.push(i % 2, i >> 1, 0); } quad.i.push(0, 1, 2, 2, 1, 3);
  const floor = shape(); floor.p.push(-60, 0, 8, 60, 0, 8, -60, 0, -60, 60, 0, -60); for (let i = 0; i < 4; i++) { floor.n.push(0, 1, 0); floor.t.push(0, 0, 0); } floor.i.push(0, 1, 2, 2, 1, 3);
  const tub = shape();                                          // a tub standing on 0, one unit in radius
  [[0.86, 0, 0], [0.95, 0.05, 0], [0.965, 0.14, 0], [0.965, 2.15, 0], [1.0, 2.15, 1], [1.03, 2.19, 1], [1.03, 2.55, 1], [0.97, 2.62, 1], [0, 2.62, 1]].forEach(([r, y, part], j, all) => {
    const [r0, y0] = all[Math.max(0, j - 1)], [r1, y1] = all[Math.min(all.length - 1, j + 1)], l = Math.hypot(y1 - y0, r0 - r1);
    for (let i = 0; i <= 40; i++) { const a = Math.PI * 1.5 - i / 40 * TAU; tub.p.push(Math.cos(a) * r, y, -Math.sin(a) * r * -1); tub.n.push(Math.cos(a) * (y1 - y0) / l, (r0 - r1) / l, Math.sin(a) * (y1 - y0) / l); tub.t.push(i / 40, (y - 0.2) / 1.76, part); }
  }); tie(tub, 0, 40, 8);
  const slab = shape();
  for (const [n, u, v] of [[[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]]) {
    const b = slab.p.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { slab.p.push(...n.map((k, s) => k + u[s] * i + v[s] * j)); slab.n.push(...n); slab.t.push(0, j, 0); }
    slab.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const S = Object.fromEntries(Object.entries({ cave, hang, field, rock, stone, quad, floor, tub, slab }).map(([k, s]) => [k, upload(s)]));

  // ---------- Camera and drawing ----------
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = (v) => v.map((x) => x / Math.hypot(...v)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) o[i] += b[(i & 12) + k] * a[k * 4 + (i & 3)]; return o; };
  const place = (x, y, z, sx = 1, sy = sx, sz = sx, spin = 0, lean = 0) => {
    const c = Math.cos(spin), s = Math.sin(spin), C = Math.cos(lean), L = Math.sin(lean);
    return [c * C * sx, L * sx, -s * C * sx, 0, -c * L * sy, C * sy, s * L * sy, 0, s * sz, 0, c * sz, 0, x, y, z, 1];
  };
  let dpr = 1, pen = 5, quality = 1, W = 1, H = 1, frame = cv;               // frame: whose size to draw at
  function look(eye, to, fov, o = {}) {                          // starts a picture; fov covers the shorter side of tall screens too
    dpr = Math.min(devicePixelRatio, 1.75) * quality; pen = Math.min(11, Math.max(5, Math.min(innerWidth, innerHeight) / 115)) * dpr;      // pen: how far apart the strokes are
    W = Math.round(frame.clientWidth * dpr) || 1; H = Math.round(frame.clientHeight * dpr) || 1;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT);
    const f = 1 / Math.tan(fov / 2), n = 0.1, F = 120, z = norm(eye.map((x, i) => x - to[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    const view = mul([f * H / W, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0], [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
    set('Matrix4fv', 'vp', false, view); set('3f', 'eye', ...eye); set('2f', 'res', W, H);
    for (const [k, d] of Object.entries({ px: pen, flood: 2, open: 2, shut: 0, gloom: 1, time: 0, amount: 0 })) set('1f', k, o[k] ?? d);
    set('3f', 'lit', ...(o.lit || RED)); set('3f', 'sky', ...(o.sky || RED));
    return view;
  }
  function draw(s, kind, where, { tint, item = 0, edge = 0 } = {}) {
    gl.bindVertexArray(S[s].vao); set('1i', 'kind', kind); set('1i', 'item', item); if (tint) set('3f', 'tint', ...tint);
    if (where) set('Matrix4fv', 'm', false, where);
    set('1f', 'fat', 0); gl.cullFace(gl.BACK); gl.drawElements(gl.TRIANGLES, S[s].n, gl.UNSIGNED_SHORT, 0);
    if (edge) { set('1f', 'fat', edge * Math.max(dpr, pen / 7)); gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, S[s].n, gl.UNSIGNED_SHORT, 0); }
  }
  const RED = [220 / 255, 18 / 255, 25 / 255], PAPER = [246 / 255, 239 / 255, 223 / 255], BLACK = [11 / 255, 8 / 255, 8 / 255], ONE = place(0, 0, 0);
  const colours = [[0.16, 0.62, 0.9], [1, 0.8, 0.1], [0.45, 0.8, 0.22]];                                          // whey, creatine, hydration
  const plastic = [BLACK, BLACK, PAPER];
  const tall = () => frame.clientHeight > frame.clientWidth;
  const flame = (i, where) => { gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.depthMask(false); draw('quad', 4, where, { tint: colours[i], item: i }); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); };     // last, over everything else
  const jar = (i, where) => draw('tub', 3, where, { item: i, tint: plastic[i], edge: 2.4 });

  return {
    colours, PAPER, RED,
    set quality(q) { quality = q; }, get quality() { return quality; },
    // Draws a scene once into another canvas, which keeps it as a picture
    still(to, scene) { frame = to; scene(); to.width = W; to.height = H; to.getContext('2d').drawImage(cv, 0, 0); frame = cv; },

    // The hand wipes the ice: (x, y) from 0 to 1, how hard from 0 to 1; all melts the rest. Returns how much of the middle is bare
    wipe(x, y, hard, dt, melt) {
      const wide = cv.clientWidth / cv.clientHeight, [r, reach] = tall() ? [0.11, 0.36] : [0.13, 0.14], cool = Math.exp(-dt * 2.2); let bare = 0, all = 0;
      for (let j = 0, k = 0; j < GH; j++) for (let i = 0; i < GW; i++, k += 2) {
        const u = (i + 0.5) / GW - 0.5, v = (j + 0.5) / GH - 0.5, a = (u + 0.5 - x) * wide / r, b = (v + 0.5 - y) / r, push = Math.max(0, 1 - a * a - b * b) * 1.5 * hard;
        let ice = marks[k + 1] + push * dt * 9; if (melt) ice = Math.max(ice, melt * 2.4 - Math.sqrt(u * u * wide * wide + v * v) * 1.6);
        marks[k] = Math.max(marks[k] * cool, push); marks[k + 1] = ice > 1 ? 1 : ice;
        if (u < reach && u > -reach && v < 0.32 && v > -0.28) { all++; if (ice > 0.5) bare++; }
        bytes[k] = Math.min(255, marks[k] * 200); bytes[k + 1] = marks[k + 1] * 255;
      }
      gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RG, gl.UNSIGNED_BYTE, bytes);
      return bare / all;
    },
    clear() { marks.fill(0); },
    wall(glow) {
      look([0, 0, 1], [0, 0, 0], 1, { amount: glow }); picture('img/cover.avif');
      const h = Math.min(H * 0.84, W * 1.2), w = h * 0.842; set('4f', 'box', (W - w) / 2, H * 0.52 - h / 2, w, h);
      draw('quad', 7);
    },

    // The hall of ice. walk: 0 at the door, 1 at the far end. rise: how high the camera looks down from
    hall({ walk, rise = 0, turn = 0, time = 0, ...o }) {
      const z = 3 - walk * 25.5, up = 1.75 + rise * 3.2;
      look([turn * 0.6, up, z], [turn * 2.4, 2.1 + rise * 2.4, z - 10], tall() ? 1.12 : 0.92, { time, ...o });
      draw('cave', 0, ONE, { edge: 2 }); draw('hang', 0, ONE, { edge: 2 });
      picture('img/labels.avif');
      if (!o.empty) [-1, 0, 1].forEach((x, i) => jar(i, place(x * 1.05, 1.05, -32.4, 0.36)));
      draw('floor', 1, ONE); draw('quad', 6);
      if (!o.empty) [-1, 0, 1].forEach((x, i) => flame(i, place(x * 1.05 - 0.75, 1.0, -32.9, 1.5, 2.7)));
    },

    // Three tubs on slabs of ice. Returns where each one is on screen, so the page can put its buttons there
    shelf({ time, lift, spin }) {
      const t = tall(), view = look(t ? [0, 4.3, 10.8] : [0, 2.5, 8.2], t ? [0, 3.75, 0] : [0, 1.35, 0], t ? 0.86 : 0.66, { time, amount: t ? 0.42 : 0.3 });
      const spots = t ? [[-0.8, 5.15, -0.3], [0.8, 2.65, 0], [-0.8, 0.15, 0.3]] : [[-2.25, 0, 0], [0, 0, 0], [2.25, 0, 0]], size = t ? 0.8 : 0.72;
      picture('img/labels.avif');
      const out = spots.map(([x, y, z], i) => {
        const up = lift[i], bob = Math.sin(time * 1.6 + i * 2) * 0.05 * (0.4 + up), at = [x, y + up * (t ? 0.2 : 0.55) + bob, z + up * 0.5];
        jar(i, place(...at, size, size, size, spin[i], Math.sin(time * 1.3 + i) * 0.04 * up));
        set('4f', 'box', x, z, 1 - up * 0.45, 0);
        draw('slab', 2, t ? place(x * 2, y - 0.13, z, 1.75, 0.13, 1.05) : place(x, y - 0.5, z, 1.11, 0.5, 1.35), { edge: 2.2 });
        const c = [at[0], at[1] + size * 1.3, at[2], 1], p = [0, 1, 3].map((r) => view[r] * c[0] + view[r + 4] * c[1] + view[r + 8] * c[2] + view[r + 12]);
        return { x: (p[0] / p[2] + 1) / 2, y: (1 - p[1] / p[2]) / 2, h: 1 / p[2] };
      });
      draw('quad', 8);
      spots.forEach(([x, y, z], i) => { if (lift[i] > 0.02) flame(i, place(x - 1.45 * lift[i], y - 0.1, z - 0.9, 2.9 * lift[i], 4.3 * lift[i])); });
      return out;
    },

    // The same three on one block of ice, against plain red
    stone() {
      const t = tall(), x0 = t ? -1.15 : -1.5;
      look([x0 - 0.4, t ? 4.6 : 3.6, 11], [x0, t ? 3.2 : 2.2, 0], t ? 0.82 : 0.5, { lit: PAPER, gloom: 0 }); picture('img/labels.avif');
      [-1, 0, 1].forEach((x, i) => jar(i, place(x * (t ? 0.8 : 1.03), 2, 0.4 - Math.abs(x) * (t ? 0.8 : 0.35), 0.48, 0.48, 0.48, x * -0.2)));
      draw('stone', 0, ONE, { edge: 2.4 }); draw('quad', 6);
    },

    beam(amount, time, o) { look([0, 0, 1], [0, 0, 0], 1, { amount, time, ...o }); draw('quad', 9); },

    // The hall breaks open: white ice against a red sky, with pieces flying past
    sky({ p, time, ...o }) {
      const z = 3.5 - p * 4, tl = tall();
      look([0, 2 + (1 - p) * 9, z], [0, 2.6 + (1 - p) * 8.6, z - 10], tl ? 1.12 : 0.92, { lit: PAPER, gloom: 0, time, ...o });
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4, far = 4 + (i * 37 % 11), s = 0.25 + (i * 13 % 7) * 0.09;
        draw('rock', 0, place(Math.sin(a) * (1.2 + far * 0.42) * (tl ? 0.6 : 1), 3 + (i * 29 % 17) * 0.75 + time * 0.12 * (1 + i % 3) - p * 1.5, z - far, s, s * 1.5, s, time * 0.3 + i, time * 0.22 + i * 2), { edge: 2 });
      }
      draw('field', 0, ONE, { edge: 2 }); draw('floor', 1, ONE); draw('quad', 6);
    },
  };
}
