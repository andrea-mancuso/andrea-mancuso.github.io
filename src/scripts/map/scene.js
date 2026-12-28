// The dark figures of the home page (the two cities, the truck and its drone, Cádiz, the map of the places), drawn from open data with WebGL 2. No library.
// Streets, coasts and heights are real. The scene is kept relative to the point the camera looks at,
// so that a street of 50 m and a sea of 2,000 km fit in the same picture.

const R = 6371.0088, F0 = 38.7 * Math.PI / 180, L0 = 4, K = R * Math.cos(F0);
const merc = (la) => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360));
export const world = (la, lo) => [K * (lo - L0) * Math.PI / 180, K * (merc(la) - merc(38.7))]; // km, conformal
export const unworld = (x, y) => [2 * Math.atan(Math.exp(y / K + merc(38.7))) * 180 / Math.PI - 90, x / K * 180 / Math.PI + L0];
export const kmBetween = ([a, b], [c, d]) => { const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

/* ------------------------------------------------------------------ data -> geometry */
const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function heights(grids) {
  const G = (grids || []).map((g) => { const z = new Float32Array(g.z.length); let p = 0; for (let i = 0; i < z.length; i++) { p += g.z[i]; z[i] = p * g.unit / 1000; } return { ...g, z }; });
  const at = (x, y) => {
    for (const g of G) {
      const u = (x * 1000 - g.x) / g.step, v = (y * 1000 - g.y) / g.step; if (u < 0 || v < 0 || u >= g.w - 1 || v >= g.h - 1) continue;
      const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * g.w + i, z = g.z;
      return (z[k] * (1 - a) + z[k + 1] * a) * (1 - b) + (z[k + g.w] * (1 - a) + z[k + g.w + 1] * a) * b;
    }
    return 0;
  };
  return { G, at, gaps: G.length ? [[6300, 3100, 22900, 11500], [-14300, -16000, 7600, -3700]] : [] };
}

/** The street network of a city: junctions (km from its centre), streets as polylines, neighbours of each junction. */
export function network(c, H = { at: () => 0 }) {
  const n = c.nodes.length / 2, X = new Float32Array(n), Y = new Float32Array(n);
  for (let i = 0, x = 0, y = 0; i < n; i++) { x += c.nodes[2 * i]; y += c.nodes[2 * i + 1]; X[i] = x / 500; Y[i] = y / 500; }
  const E = [], f = c.streets, adj = Array.from({ length: n }, () => []);
  for (let i = 0, u = 0; i < f.length;) {
    u += f[i]; const v = u + f[i + 1], k = f[i + 2], m = f[i + 3]; i += 4;
    const p = [X[u], Y[u]]; let x = X[u] * 500, y = Y[u] * 500;
    for (let j = 0; j < m; j++, i += 2) { x += f[i]; y += f[i + 1]; p.push(x / 500, y / 500); }
    p.push(X[v], Y[v]); let L = 0; const cum = [0], z = [];
    for (let j = 2; j < p.length; j += 2) cum.push(L += Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]));
    for (let j = 0; j < p.length; j += 2) z.push(H.at(p[j], p[j + 1]));
    const e = { u, v, k, p, z, cum, L }; adj[u].push(e); adj[v].push(e); E.push(e);
  }
  // a lamp at every crossing, stronger on the main streets
  const best = new Uint8Array(n).fill(9); for (const e of E) { best[e.u] = Math.min(best[e.u], e.k); best[e.v] = Math.min(best[e.v], e.k); }
  return { n, X, Y, Z: Float32Array.from(X, (x, i) => H.at(x, Y[i])), E, adj, best };
}

/**
 * The light on the streets: distance (km) along the network from the junctions in `from`, [[junction, km already spent], ...] (Dijkstra).
 * Without `from`: from the centre, and every separate piece of the network from its own nearest junction.
 * seg: the streets as segments [x y z d, x y z d, class, phase]; lamp: [x y z d, strength, seed].
 */
export function field(net, from) {
  const { n, X, Y, Z, E, adj, best } = net, D = new Float64Array(n).fill(Infinity), par = new Array(n).fill(null), h = [], order = [];
  const push = (d, i) => { let k = h.length; h.push([d, i]); while (k) { const q = (k - 1) >> 1; if (h[q][0] <= d) break; h[k] = h[q]; k = q; } h[k] = [d, i]; };
  const pop = () => { const t = h[0], l = h.pop(); if (h.length) { let k = 0; for (;;) { let q = 2 * k + 1; if (q >= h.length) break; if (q + 1 < h.length && h[q + 1][0] < h[q][0]) q++; if (h[q][0] >= l[0]) break; h[k] = h[q]; k = q; } h[k] = l; } return t; };
  const run = () => { while (h.length) { const [d, u] = pop(); if (d > D[u]) continue; order.push(u); for (const e of adj[u]) { const v = e.u === u ? e.v : e.u; if (d + e.L < D[v] - 1e-9) { D[v] = d + e.L; par[v] = e; push(D[v], v); } } } };
  if (from) { for (const [i, d] of from) if (d < D[i]) { D[i] = d; push(d, i); } run(); for (let i = 0; i < n; i++) if (D[i] === Infinity) D[i] = 999; }
  else for (const s of (net.near ||= [...X.keys()].sort((a, b) => X[a] ** 2 + Y[a] ** 2 - X[b] ** 2 - Y[b] ** 2))) { if (D[s] < Infinity) continue; D[s] = Math.hypot(X[s], Y[s]) * 1.2; push(D[s], s); run(); }
  // the lights keep their rhythm along the main branch of the tree of shortest paths and change it on the side branches
  const size = new Int32Array(n).fill(1), up = (v) => (par[v].u === v ? par[v].v : par[v].u), heavy = new Int32Array(n).fill(-1);
  for (let i = order.length - 1; i >= 0; i--) { const v = order[i]; if (par[v]) { const p = up(v); size[p] += size[v]; if (heavy[p] < 0 || size[v] > size[heavy[p]]) heavy[p] = v; } }
  const ph = new Float32Array(n); order.forEach((v, i) => { ph[v] = par[v] && heavy[up(v)] === v ? ph[up(v)] : rnd(i + 1); });
  const out = net.seg ||= new Float32Array(E.reduce((t, e) => t + e.cum.length - 1, 0) * 10), lamp = []; let far = 0, o = 0;
  for (const e of E) {
    const tree = par[e.v] === e ? e.v : par[e.u] === e ? e.u : -1, a = D[e.u], b = D[e.v], L = e.L || 1, f = tree < 0 ? -1 : ph[tree]; far = Math.max(far, a, b);
    // on a street reached from both ends the light meets where the two walks are equally long
    const at = (s) => Math.min(a + s, b + L - s);
    for (let j = 0; j + 1 < e.cum.length; j++) { out[o] = e.p[2 * j]; out[o + 1] = e.p[2 * j + 1]; out[o + 2] = e.z[j]; out[o + 3] = at(e.cum[j]); out[o + 4] = e.p[2 * j + 2]; out[o + 5] = e.p[2 * j + 3]; out[o + 6] = e.z[j + 1]; out[o + 7] = at(e.cum[j + 1]); out[o + 8] = e.k; out[o + 9] = f; o += 10; }
  }
  for (let i = 0; i < n; i++) if (best[i] < 9) lamp.push(X[i], Y[i], Z[i], D[i], best[i] < 2 ? 1 : best[i] < 3 ? .75 : .5, rnd(i + .5));
  return { seg: out, lamp: new Float32Array(lamp), far, D };
}
const rings = (list, f) => list.map((l) => { let x = 0, y = 0; const o = []; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; o.push(f(x, y)); } return o; });
/** The coast as segments, without the straight edges where the data were cut. */
function shore(R, k, edge) {
  const out = [];
  for (const r of R) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (edge && edge(a) && edge(b)) return; out.push(a[0], a[1], 0, Math.hypot(...a), b[0], b[1], 0, Math.hypot(...b), k, 0); });
  return new Float32Array(out);
}
/** A picture of the land (white) and the sea (black), used as a texture. */
function mask(size, km, cx, cy, layers, fade) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), s = size / km; g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  const X = (x) => (x - cx) * s + size / 2, Y = (y) => size / 2 - (y - cy) * s;
  for (const { R, box } of layers) {
    if (box) { g.fillStyle = '#000'; g.fillRect(X(box[0]), Y(box[3]), (box[2] - box[0]) * s, (box[3] - box[1]) * s); }
    g.fillStyle = '#fff'; g.beginPath(); for (const r of R) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } g.fill('evenodd');
  }
  if (fade) { // the land fades out at the border of the data
    const [x0, y0, x1, y1, k] = fade; for (const [a, b, c, d, ...r] of [[x0, 0, x0 + k, 0, x0, y0, x0 + k, y1], [x1, 0, x1 - k, 0, x1 - k, y0, x1, y1], [0, y0, 0, y0 + k, x0, y0, x1, y0 + k], [0, y1, 0, y1 - k, x0, y1 - k, x1, y1]]) { const q = g.createLinearGradient(X(a), Y(b), X(c), Y(d)); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(X(r[0]) - 1, Y(r[3]) - 1, (r[2] - r[0]) * s + 2, (r[3] - r[1]) * s + 2); }
  }
  return c;
}
/** How far a point (metres) is from where the heights stop: 0 at the border, 1 from 7.5 km inside. The plain and the gulf between the two pieces are not a border.
 *  Seen from high up, the hills go down and fade there: without this the end of the data shows as the edge of a slab. */
function inland({ G, gaps = [] }) {
  const B = G.map((g) => [g.x - 1300, g.y - 1300, g.x + (g.w - 1) * g.step + 1300, g.y + (g.h - 1) * g.step + 1300]).concat(gaps), C = Array.from({ length: 16 }, (_, a) => [Math.cos(a * Math.PI / 8), Math.sin(a * Math.PI / 8)]);
  const known = (x, y) => B.some((b) => x > b[0] && y > b[1] && x < b[2] && y < b[3]);
  return (x, y) => { for (let k = 5; k > 0; k--) if (C.every((c) => known(x + 1500 * k * c[0], y + 1500 * k * c[1]))) return k / 5; return 0; };
}
function relief(H) {
  const inside = inland(H), V = new Float32Array(H.G.reduce((t, g) => t + g.w * g.h, 0) * 6), I = new Uint32Array(H.G.reduce((t, g) => t + (g.w - 1) * (g.h - 1), 0) * 6); let base = 0, v = 0, n = 0;
  for (const { w, h, step, x, y, z } of H.G) {
    const st = step / 1000, X = x / 1000, Y = y / 1000;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, nx = (z[i ? k - 1 : k] - z[i < w - 1 ? k + 1 : k]) / (2 * st), ny = (z[j ? k - w : k] - z[j < h - 1 ? k + w : k]) / (2 * st), l = Math.sqrt(nx * nx + ny * ny + 1);
      V[v] = X + i * st; V[v + 1] = Y + j * st; V[v + 2] = z[k]; V[v + 3] = nx / l; V[v + 4] = ny / l; V[v + 5] = z[k] > 0 ? inside(x + i * step, y + j * step) : 0; v += 6;
      if (i < w - 1 && j < h - 1 && z[k] + z[k + 1] + z[k + w] + z[k + w + 1] > 0) { const a = base + k; I[n] = a; I[n + 1] = a + 1; I[n + 2] = a + w; I[n + 3] = a + 1; I[n + 4] = a + w + 1; I[n + 5] = a + w; n += 6; }
    }
    base += w * h;
  }
  return { V, I: I.subarray(0, n) };
}
/** A small seamless pattern of waves: the slope of the water in two directions, 128 = flat. */
function ripples(N = 256) { // N: a power of 2
  const o = new Uint8Array(N * N * 2).fill(128), a = new Float32Array(N * N), b = new Float32Array(N * N), c = new Float32Array(N);
  for (let q = 0; q < 26; q++) {
    const t = rnd(q) * 6.283, f = 2 + rnd(q + 50) * 13, fx = Math.round(Math.cos(t) * f), fy = Math.round(Math.sin(t) * f), p = rnd(q + 99) * 6.283, g = 1 / (1 + f * .25);
    for (let i = 0; i < N; i++) c[i] = Math.cos(i / N * 6.28319 + p) * g; // whole waves only: the angle repeats after N steps
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const s = c[(fx * i + fy * j) & (N - 1)], k = j * N + i; a[k] += s * fx; b[k] += s * fy; }
  }
  for (let k = 0; k < N * N; k++) { o[2 * k] = 128 + 5.5 * Math.max(-22, Math.min(22, a[k])); o[2 * k + 1] = 128 + 5.5 * Math.max(-22, Math.min(22, b[k])); }
  return { data: o, w: N };
}
/* The geometry of a city, in steps of a few hundredths of a second: worked out once and shared by all the scenes of the page. */
const STEPS = [
  (o, c) => { o.net ||= network(c, (o.H = heights(c.grids))); },
  (o) => { o.st ||= field(o.net); },
  (o, c) => { o.land ||= rings(c.land.rings, (x, y) => [x / 500, y / 500]); if (o.H.G.length) o.ter ||= relief(o.H); },
], done = new WeakMap(); let water;
const parts = (c) => done.get(c) || done.set(c, {}).get(c);

/* ------------------------------------------------------------------ shaders */
const SKY = `
uniform vec3 uNight, uIndigo, uPlum, uOrange, uAmber, uSun; uniform vec2 uSunDir; uniform vec3 uSunV; uniform float uDawn;
vec3 sky(vec3 d, float soft){
  float el=max(d.z,0.)+soft*.5, s=exp((dot(normalize(d.xy+1e-6),uSunDir)-1.)*2.6);
  vec3 c=mix(mix(uIndigo,uNight,.25),uNight,smoothstep(.02,.26,el));
  c=mix(c,uPlum,exp(-el/mix(.05,.105,s))*mix(.42,.95,s)*uDawn);
  c=mix(c,uOrange,exp(-el/mix(.018,.052,s))*min(1.,s*1.25)*uDawn);
  c=mix(c,uAmber,exp(-el/.02)*s*s*.95*uDawn);
  float a=distance(normalize(d),uSunV); // the angle from the sun, for small angles
  float g=uDawn*(.62*exp(-a*a/(.0022+soft*.1))+.2*exp(-a*7.)); c=mix(c,mix(uOrange,uSun,.35+.4*g),min(1.,g));
  return c;
}`;
const BG_V = `#version 300 es
precision highp float; uniform vec3 uF, uR, uU; uniform vec4 uLens; out vec3 vDir;
void main(){ vec2 p=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.))[gl_VertexID]; gl_Position=vec4(p,1.,1.); vDir=uF+uR*(p.x-uLens.z)*uLens.x+uU*(p.y-uLens.w)*uLens.y; }`;
const BG_F = `#version 300 es
precision highp float; in vec3 vDir; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform vec3 uEye, uF, uR, uU; uniform vec2 uCity, uTarget, uEuro; uniform float uT, uDist, uNear, uCitySize, uEuroSize, uPx; uniform sampler2D uMask, uMaskE, uWave; uniform vec3 uLand, uSea, uCoast; uniform float uPaper;
${SKY}
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec3 d=normalize(vDir), c; float glow=0.; vec3 S=uSunV;
  float horizon=smoothstep(-.0012,.0004,d.z);
  vec3 up=sky(d,0.);
  if(d.z>-.004){ // stars and the disc of the sun
    vec2 q=vec2(atan(d.x,d.y)*90.,d.z*90.), id=floor(q); float h=hash(id); vec2 f=fract(q)-.5-(vec2(hash(id+3.1),hash(id+7.7))-.5)*.7;
    float st=step(.965,h)*(1.-smoothstep(.0,.09,length(f)))*(.5+.5*sin(uT*1.3+h*90.)); up+=vec3(.8,.85,1.)*st*smoothstep(.1,.5,d.z)*(.35+.5*(1.-uDawn));
    // the disc is measured on the screen, so that it stays round near the corners
    float k=dot(S,uF), a=k<.05?9.:length(vec2(dot(vDir,uR),dot(vDir,uU))-vec2(dot(S,uR),dot(S,uU))/k), disc=(1.-smoothstep(.0128,.0145,a))*uDawn; up=mix(up,mix(uAmber,uSun,.3)*vec3(1.14,1.05,.92),disc); glow=disc*.16;
  }
  c=up;
  if(d.z<.0015){
    float dz=min(d.z,-.0004), t=uEye.z/-dz; vec2 g=uEye.xy+d.xy*t; float far=t/uDist;
    vec2 uv=(g+uTarget-uCity)/uCitySize+.5, ue=(g+uTarget-uEuro)/uEuroSize+.5; uv.y=1.-uv.y; ue.y=1.-ue.y;
    vec2 e=abs(uv-.5); float in1=(1.-smoothstep(.47,.5,max(e.x,e.y)))*uNear; float land=mix(texture(uMaskE,ue).r,texture(uMask,uv).r,in1);
    float soft=mix(textureLod(uMaskE,ue,3.5).r,textureLod(uMask,uv,4.).r,in1*(1.-smoothstep(12.,70.,uDist)));
    // water: the sky mirrored by small waves
    float sc=mix(1.,.02,smoothstep(20.,300.,uDist)); vec2 w=(texture(uWave,g*sc*.23+uT*vec2(.004,.007)).rg+texture(uWave,g*sc*.61-uT*vec2(.011,.006)).rg+texture(uWave,g*sc*1.9+uT*vec2(.02,-.017)).rg-1.5)*.34;
    vec3 n=normalize(vec3(w*(.55+.45*smoothstep(0.,1.5,far)),1.)), r=reflect(d,n); r.z=abs(r.z)+.012; float fr=.03+.97*pow(1.-max(-d.z,0.),4.2);
    vec3 water=mix(uSea,sky(normalize(r),.03),fr*mix(.3,1.,uDawn)); float spark=pow(max(dot(normalize(r),S),0.),300.)*uDawn; water=mix(water,mix(uAmber,uSun,spark*.8),min(1.,spark*1.25));
    water+=uCoast*soft*(1.-land)*mix(.16*mix(1.,.6,uDawn),-.07,uPaper);
    vec3 earth=uLand*(1.+.5*soft*(1.-uPaper)), hz=sky(vec3(normalize(d.xy),.0),0.);
    vec3 col=mix(water,earth,land); float f1=(1.-exp(-max(0.,far-.7)*.34))*uNear, f2=smoothstep(4.,60.,far)*uNear; col=mix(col,mix(mix(uIndigo*.55,uPlum*.5,uDawn*.7),uLand,uPaper),f1*mix(.0,.8,land)); col=mix(col,hz,f2*mix(.9,.96,land));
    c=mix(col,up,horizon);
  }
  o0=vec4(c+(hash(gl_FragCoord.xy)-.5)/200.,1.); o1=vec4(mix(uAmber,uSun,.3)*glow,1.);
}`;
const TER_V = `#version 300 es
precision highp float; layout(location=0) in vec3 p; layout(location=1) in vec2 n; layout(location=2) in float e; uniform mat4 uVP; uniform vec3 uOff; uniform float uZ, uCut; out vec3 vP; out vec3 vN; out float vH, vE;
void main(){ float k=mix(1.,e,uCut), h=p.z*k; vE=mix(1.,smoothstep(0.,.7,e),uCut); vP=vec3(p.xy+uOff.xy,h*uZ); vN=vec3(n*uZ*k,sqrt(max(0.,1.-dot(n,n)))); vH=h; gl_Position=uVP*vec4(vP,1.); }`;
const TER_F = `#version 300 es
precision highp float; in vec3 vP; in vec3 vN; in float vH, vE; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform vec3 uEye, uLand, uLine; uniform float uDist, uFront, uGain, uPx, uShow, uCut, uPaper;
${SKY}
void main(){
  float k=vH/.075, fk=fwidth(k), A=uShow*vE; if(vH<.004||A<.01) discard; vec3 v=vP-uEye; float D=length(v); v/=D; vec3 n=normalize(vN); float far=D/uDist, steep=max(smoothstep(.0008,.03,1.-n.z),smoothstep(.1,.3,vH))*(1.-.7*smoothstep(20.,90.,uDist));
  vec3 hz=sky(vec3(normalize(v.xy),.0),0.); float edge=pow(max(0.,1.-abs(dot(n,-v))),4.), lit=max(0.,dot(n,normalize(vec3(uSunDir,.35))));
  vec3 c=uLand*mix(mix(1.5,1.,uPaper),mix(.7,.9,uPaper)+mix(.6,.14,uPaper)*lit,steep)+hz*edge*.2*uDawn*steep; float away=smoothstep(2.4,3.6,far), mist=(1.-exp(-max(0.,far-.7)*.34))*mix(.8,mix(.1,.78,away),smoothstep(0.,.8,vH))*uGain; c=mix(c,mix(mix(mix(uIndigo*.55,uPlum*.5,uDawn*.7),uLand,uPaper),hz*.62,away*uDawn*.55*steep),mist);
  float w=fk*mix(.75,1.,uPx-1.), l=1.-smoothstep(0.,1.25,abs(fract(k-.5)-.5)/max(w,1e-4)); l*=(1.-smoothstep(.2,.5,w))*step(.5,k);
  float on=smoothstep(-3.,6.,uFront*1.7-length(vP.xy)); o0=vec4(c*A,A); o1=vec4(uLine*l*(.2+.6*smoothstep(0.,1.2,vH))*on*uGain*(1.-.86*away)*A,A);
}`;
const SEG_V = `#version 300 es
precision highp float;
layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec2 k;
uniform mat4 uVP; uniform vec3 uOff; uniform vec2 uRes; uniform float uDist, uZ, uPx, uWide;
out float vD, vY, vH, vFog, vT; flat out vec2 vK;
void main(){
  vec4 A=uVP*vec4(a.xy+uOff.xy,a.z*uZ,1.), B=uVP*vec4(b.xy+uOff.xy,b.z*uZ,1.); float n=.03*uDist, ta=0., tb=1.;
  gl_Position=vec4(2.,2.,2.,1.); vK=k; vD=0.; vY=0.; vH=1.; vFog=0.; vT=0.;
  if(A.w<n&&B.w<n) return;
  if(A.w<n){ ta=(n-A.w)/(B.w-A.w); A=mix(A,B,ta); } else if(B.w<n){ tb=(n-A.w)/(B.w-A.w); B=mix(A,B,tb); }
  vec2 pa=A.xy/A.w*uRes*.5, pb=B.xy/B.w*uRes*.5, d=pb-pa; float L=length(d); d=L>1e-3?d/L:vec2(1.,0.);
  float near=clamp(uDist/mix(A.w,B.w,q.x),.3,1.7), c=k.x;
  float w=c<.5?1.9:c<1.5?1.7:c<2.5?1.25:c<3.5?.8:c<4.5?.65:c<5.5?1.1:c<6.5?1.:c<7.5?.9:c<8.5?2.6:2.;
  w*=uPx*uWide*(c>6.5?1.:mix(1.,near,.8)); float h=max(w*.5,.5)+1.;
  vec4 P=mix(A,B,q.x); vec2 p=mix(pa,pb,q.x)+d*(q.x*2.-1.)*min(w*.35,1.2)+vec2(-d.y,d.x)*q.y*h;
  gl_Position=vec4(p/(uRes*.5)*P.w,P.z-.0009*P.w,P.w);
  vD=mix(mix(a.w,b.w,ta),mix(a.w,b.w,tb),q.x); vY=q.y*h; vH=max(w*.5,.5); vT=min(1.,w); vFog=P.w/uDist;
}`;
const SEG_F = `#version 300 es
precision highp float;
in float vD, vY, vH, vFog, vT; flat in vec2 vK; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform float uT, uFront, uGain, uFogK, uHead, uTail, uEdge; uniform vec3 uStreet, uMain, uPulse, uCoast, uArc;
void main(){
  float c=vK.x, e=clamp(vH+.5-abs(vY),0.,1.)*vT, fog=exp(-max(0.,vFog-1.)*uFogK); vec3 col=vec3(0.);
  if(c<4.5){
    float on=.3+.7*smoothstep(0.,.5,uFront-vD), lit=step(vD,uFront), edge=exp(-abs(uFront-vD)*uEdge)*step(vD,uFront+.9/uEdge);
    float base=c<1.5?.8:c<2.5?.52:c<3.5?.32:.34; col=mix(uStreet,uMain,c<1.5?1.:c<2.5?.6:0.)*base*on;
    if(vK.y>=0.){ float s=fract((uT*(c<1.5?.55:.4)-vD)/(c<2.5?3.2:4.2)+vK.y); col+=uPulse*(exp(-s*13.)*.5+exp(-s*120.)*.75)*(c<2.5?1.:.5)*lit; }
    col+=mix(uPulse,vec3(1.),.2)*edge*.6;
  } else if(c<5.5) col=uCoast*.5*smoothstep(-2.,4.,uFront*1.5-vD);
  else if(c<7.5) col=uCoast*.55;
  else { float s=uTail>0.?vD-uTail:uHead-vD; if(s<0.) discard; col=uArc*(.6+1.1*exp(-s*30.)+.35*exp(-s*5.)); if(c>8.5){ float g=fract(vD*3.-uT*.035); col+=uArc*exp(-(1.-g)*30.)*step(1.01,uHead)*.8; } if(c<8.5){ float g=fract(vD*26.-uT*.3); col*=.72+.5*smoothstep(.35,.5,g)*(1.-smoothstep(.85,1.,g)); } }
  o0=vec4(0.); o1=vec4(col*e*fog*uGain,1.);
}`;
const PT_V = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; uniform mat4 uVP; uniform vec3 uOff; uniform float uDist, uPx, uT, uFogK, uClose; out float vA, vR;
void main(){ float tw=.5+.5*sin(uT*1.7+p.z*40.+p.x); vec4 P=uVP*vec4(p.xy+uOff.xy,0.,1.); gl_Position=P.w<.02*uDist?vec4(2.,2.,2.,1.):P; float near=uDist/max(P.w,1e-3), s=p.z;
  gl_PointSize=(1.6+s*s*.085+s*.25)*(1.+1.1*uClose)*uPx*clamp(near,.5,2.2); vA=(.34+.085*s)*(1.+1.2*uClose)*(.84+.16*tw)*exp(-max(0.,P.w/uDist-1.05)*uFogK); vR=s; }`;
const PT_F = `#version 300 es
precision highp float; in float vA, vR; uniform vec3 uCol, uCol2; uniform float uGain; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ vec2 c=gl_PointCoord*2.-1.; float r=dot(c,c); if(r>1.) discard; o0=vec4(0.); o1=vec4(mix(uCol,uCol2,smoothstep(2.,8.,vR))*(exp(-r*2.6)-.07)*vA*uGain,1.); }`;
const LAMP_V = `#version 300 es
precision highp float;
layout(location=0) in vec4 p; layout(location=1) in vec2 k; uniform mat4 uVP; uniform vec3 uOff; uniform float uDist, uPx, uT, uZ, uFront, uGain, uFogK; out float vA;
void main(){ vec4 P=uVP*vec4(p.xy+uOff.xy,p.z*uZ+.006,1.); gl_Position=P.w<.03*uDist?vec4(2.,2.,2.,1.):vec4(P.xy,P.z-.001*P.w,P.w); float near=uDist/max(P.w,1e-3);
  gl_PointSize=(1.1+1.5*k.x+1.2*k.y)*uPx*clamp(near,.55,1.7); float on=smoothstep(-.05,.35,uFront-p.w-k.y*.5); vA=(.35+.65*k.y)*k.x*on*(.88+.12*sin(uT*2.+k.y*50.))*exp(-max(0.,P.w/uDist-1.)*uFogK)*uGain; }`;
const LAMP_F = `#version 300 es
precision highp float; in float vA; uniform vec3 uCol; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ vec2 c=gl_PointCoord*2.-1.; float r=dot(c,c); if(r>1.) discard; o0=vec4(0.); o1=vec4(uCol*(1.-r)*vA*1.5,1.); }`;
const FS_V = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.))[gl_VertexID]; gl_Position=vec4(p,0.,1.); uv=p*.5+.5; }`;
const BLUR_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 d;
void main(){ vec3 c=texture(t,uv).rgb*.227; c+=(texture(t,uv+d*1.385).rgb+texture(t,uv-d*1.385).rgb)*.316; c+=(texture(t,uv+d*3.231).rgb+texture(t,uv-d*3.231).rgb)*.0703; o=vec4(c,1.); }`;
const MIX_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D g, s, b1, b2; uniform float uBloom, uFade, uPaper; uniform vec3 uNight;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 smoothEdges(vec2 p){ // FXAA, after T. Lottes
  vec2 e=1./vec2(textureSize(g,0)); vec3 W=vec3(.299,.587,.114), m=texture(g,p).rgb; float a=dot(texture(g,p+vec2(-1.,-1.)*e).rgb,W), b=dot(texture(g,p+vec2(1.,-1.)*e).rgb,W), c=dot(texture(g,p+vec2(-1.,1.)*e).rgb,W), d=dot(texture(g,p+vec2(1.,1.)*e).rgb,W), l=dot(m,W);
  float lo=min(l,min(min(a,b),min(c,d))), hi=max(l,max(max(a,b),max(c,d))); if(hi-lo<.03) return m; vec2 D=vec2(-((a+b)-(c+d)),(a+c)-(b+d));
  D=clamp(D/(min(abs(D.x),abs(D.y))+max((a+b+c+d)*.03,.008)),-8.,8.)*e; vec3 A=.5*(texture(g,p+D*(1./3.-.5)).rgb+texture(g,p+D*(2./3.-.5)).rgb), B=A*.5+.25*(texture(g,p-D*.5).rgb+texture(g,p+D*.5).rgb); float k=dot(B,W); return k<lo||k>hi?A:B; }
void main(){ vec3 bg=smoothEdges(uv), c=texture(s,uv).rgb+(texture(b1,uv).rgb*.85+texture(b2,uv).rgb*1.05)*uBloom; vec3 ink=bg*exp(-c*2.4); /* on the light page the same lines are ink instead of light */ c=1.-exp(-c*1.3); o=vec4(mix(uNight,mix(bg*(1.-c*.6)+c,ink,uPaper),uFade)+(h(gl_FragCoord.xy)-.5)/255.,1.); }`;

/* ------------------------------------------------------------------ camera */
function lens(cam, asp, fov) {
  const { pitch: p, bearing: b, dist: D } = cam, f = 1 / Math.tan(fov / 2), sb = Math.sin(b), cb = Math.cos(b), sp = Math.sin(p), cp = Math.cos(p);
  const F = [sb * sp, cb * sp, -cp], Rr = [cb, -sb, 0], U = [sb * cp, cb * cp, sp], e = [-F[0] * D, -F[1] * D, -F[2] * D], d = (v) => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]);
  const n = D * .02, a = 80 * D, A = (a + n) / (a - n), B = -2 * a * n / (a - n), sx = cam.shiftX || 0, sy = cam.shiftY || 0, r = [...Rr, d(Rr)], u = [...U, d(U)], z = [...F, d(F)], fx = f / asp;
  const M = [r.map((v, i) => v * fx + z[i] * sx), u.map((v, i) => v * f + z[i] * sy), z.map((v, i) => v * A + (i === 3 ? B : 0)), z], o = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = M[i][j];
  return { m: o, F, R: Rr, U, e, tan: [1 / fx, 1 / f, sx, sy] };
}
/** Point of the scene (km from the camera's target) -> screen position in -1..1 and depth. */
export const project = (M, x, y, z) => { const w = M[3] * x + M[7] * y + M[11] * z + M[15]; return [(M[0] * x + M[4] * y + M[8] * z + M[12]) / w, (M[1] * x + M[5] * y + M[9] * z + M[13]) / w, w]; };

/** Smooth and efficient flight between two views (van Wijk and Nuij, 2003): [x, y, visible width]. */
export function zoomPath(a, b, rho = 1.25) {
  const [ax, ay, w0] = a, [bx, by, w1] = b, dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy, r2 = rho * rho;
  if (d2 < 1e-9) { const S = Math.log(w1 / w0) / rho; return Object.assign((t) => [ax, ay, w0 * Math.exp(rho * t * S)], { S: Math.abs(S) }); }
  const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / rho, c = Math.cosh(r0), q = Math.sinh(r0);
  return Object.assign((t) => { const s = rho * t * S + r0, u = w0 / (r2 * d1) * (c * Math.tanh(s) - q); return [ax + u * dx, ay + u * dy, w0 * c / Math.cosh(s)]; }, { S });
}

/* ------------------------------------------------------------------ the scene */
const keep = (e) => e.preventDefault();
/** At once: after the graphics card has forgotten everything. */
export function createScene(...given) { for (let work = making(...given), r; ;) { r = work.next(); if (r.done) return r.value; } }
/** In small steps, between which the page can answer to the reader: the first time. */
export async function sceneInSteps(...given) { for (let work = making(...given), r; ;) { r = work.next(); if (r.done) return r.value; do await new Promise((go) => setTimeout(go)); while (r.value?.()); } }
/** opts.more: programs of the caller, { NAME: [vertex shader, fragment shader] }, compiled together with those of the scene: see kit.P. Yields after each step, and a function where it is worth waiting: does the graphics card still need time? */
function* making(canvas, data, C, opts = {}) {
  canvas.addEventListener('webglcontextlost', keep); // or it would never come back
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return null; // not alpha: false: see panels.css
  const link = (v, f) => { const p = gl.createProgram(), S = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; }); gl.linkProgram(p); return [p, S]; };
  const check = ([p, S]) => { if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(S.map((o) => gl.getShaderInfoLog(o)).join('') + gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  // all the programs are sent to the driver at once, and only the last lines of this function need them
  const L = { bg: link(BG_V, BG_F), ter: link(TER_V, TER_F), seg: link(SEG_V, SEG_F), pt: link(PT_V, PT_F), lamp: link(LAMP_V, LAMP_F), blur: link(FS_V, BLUR_F), mix: link(FS_V, MIX_F) }, P = {}; for (const k in opts.more) L[k] = link(...opts.more[k]);
  const buf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }, quad = buf(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]));
  const attr = (l, n, st, o, div) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, o); if (div) gl.vertexAttribDivisor(l, 1); };
  const segs = (f) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, quad); attr(0, 2, 0, 0); const b = buf(f); attr(1, 4, 40, 0, 1); attr(2, 4, 40, 16, 1); attr(3, 2, 40, 32, 1); return { v, b, n: f.length / 10 }; };
  const pts = (f) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); buf(f); attr(0, 3, 0, 0); return { v, n: f.length / 3 }; };
  const lamps = (f) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); const b = buf(f); attr(0, 4, 24, 0); attr(1, 2, 24, 16); return { v, b, n: f.length / 6 }; };
  const mesh = ({ V, I }) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); buf(V); attr(0, 3, 24, 0); attr(1, 2, 24, 12); attr(2, 1, 24, 20); buf(I, gl.ELEMENT_ARRAY_BUFFER); return { v, n: I.length }; };
  const join = (...l) => { const o = new Float32Array(l.reduce((s, a) => s + a.length, 0)); let k = 0; for (const a of l) { o.set(a, k); k += a.length; } return o; };
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const image = (src, repeat) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (src.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, src.w, src.w, 0, gl.RG, gl.UNSIGNED_BYTE, src.data); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t; };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  /* Europe */
  const e0 = data.europe, ER = rings(e0.rings, (x, y) => world(e0.from[1] + y / e0.per, e0.from[0] + x / e0.per)), eA = world(e0.from[1], e0.from[0]), eB = world(e0.from[1] + e0.size[1] / e0.per, e0.from[0] + e0.size[0] / e0.per);
  const euroC = [(eA[0] + eB[0]) / 2, (eA[1] + eB[1]) / 2], euroS = Math.max(eB[0] - eA[0], eB[1] - eA[1]), T2 = Math.min(opts.maskSize || 2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  // opts.only: 'naples' or 'cadiz' builds that city and nothing else, 'europe' the map without the streets of the cities
  yield; const only = opts.only === 'europe' ? null : opts.only, all = only ? { data: new Uint8Array(2), w: 1 } : mask(T2, euroS, ...euroC, [{ R: ER }], [...eA, ...eB, 260]); yield; const euroMask = image(all), eEdge = ([x, y]) => x < eA[0] + 3 || x > eB[0] - 3 || y < eA[1] + 3 || y > eB[1] - 3, shores = only ? null : segs(shore(ER, 7, eEdge));
  /* the two cities */
  const CITY = 72, cities = {};
  for (const id of only ? [only] : opts.only ? [] : ['naples', 'cadiz']) {
    const c = data[id], o = parts(c); for (const step of STEPS) { yield; step(o, c); } yield; const { H, net, st, ter, land: LR } = o, at = world(...c.at), b = c.land.box.map((v) => v / 500), edge = ([x, y]) => x < b[0] + .02 || y < b[1] + .02 || x > b[2] - .02 || y > b[3] - .02;
    const near = ER.filter((r) => r.some(([x, y]) => Math.abs(x - at[0]) < 400 && Math.abs(y - at[1]) < 400)).map((r) => r.map(([x, y]) => [x - at[0], y - at[1]]));
    const S = shore(LR, 5, edge), seg = segs(join(S, st.seg)), lamp = lamps(st.lamp), shape = mask(T2, CITY, 0, 0, [{ R: near }, { R: LR, box: b }]); yield;
    cities[id] = { id, at, H, net, far: st.far, seg, lamp, mask: image(shape), ter: ter && mesh(ter) };
  }
  const W = []; const t0 = data.towns; if (!only) for (let i = 0, x = 0, y = 0; i < t0.d.length; i += 3) { x += t0.d[i]; y += t0.d[i + 1]; W.push(...world(t0.from[1] + (y + rnd(i) - .5) / t0.per, t0.from[0] + (x + rnd(i + 1) - .5) / t0.per), t0.d[i + 2]); }
  const towns = pts(new Float32Array(W));
  yield; const waves = image(water ||= ripples(), true), none = { at: euroC, mask: only ? null : euroMask }; // the map alone has no city
  /* arcs of light: {from, to} in world km, raised above the map */
  const arc = (a, b, h, cls = 8, n = 120) => { const o = [], at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h * 4 * t * (1 - t)]; for (let i = 0; i < n; i++) o.push(...at(i / n), i / n, ...at((i + 1) / n), (i + 1) / n, cls, 0); return o; };
  const flightArc = opts.only ? null : segs(new Float32Array(arc(cities.naples.at, cities.cadiz.at, opts.arc ?? 330)));
  const layers = {}, setRoute = (stops, lift = .1) => { const o = []; let L = 0; const d = stops.slice(1).map((p, i) => Math.hypot(p[0] - stops[i][0], p[1] - stops[i][1])), T = d.reduce((s, v) => s + v, 0); const marks = [0]; stops.slice(1).forEach((p, i) => { const n = Math.max(6, Math.min(60, Math.ceil(d[i] / 18))), a = arc(stops[i], p, d[i] * lift, 9, n); for (let k = 3; k < a.length; k += 10) { a[k] = (L + a[k] * d[i]) / T; a[k + 4] = (L + a[k + 4] * d[i]) / T; } o.push(...a); L += d[i]; marks.push(L / T); }); layers.route = segs(new Float32Array(o)); return { marks, length: T, at: (t) => { const s = Math.max(0, Math.min(1, t)); let i = 0; while (i + 2 < marks.length && marks[i + 1] < s) i++; const u = (s - marks[i]) / (marks[i + 1] - marks[i] || 1), a = stops[i], b = stops[i + 1]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, d[i] * lift * 4 * u * (1 - u)]; } }; };

  /* targets */
  let w = 0, h = 0, px = 1, G, q1, q2, scale = opts.scale || 1;
  const tex = (tw, th) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
  const target = (tw, th, n = 1, depth) => { const f = gl.createFramebuffer(), t = []; gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (let i = 0; i < n; i++) { t.push(tex(tw, th)); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t[i], 0); } let r; if (depth) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tw, th); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); } gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return { f, t, r, w: tw, h: th }; };
  const drop = (o) => { if (!o) return; o.t.forEach((t) => gl.deleteTexture(t)); if (o.r) gl.deleteRenderbuffer(o.r); gl.deleteFramebuffer(o.f); };
  function resize(cw, ch, dpr) {
    px = Math.min(dpr, opts.maxDpr || 2, Math.sqrt((opts.maxPixels || 6e6) / (cw * ch))) * scale; const nw = Math.max(2, Math.round(cw * px)), nh = Math.max(2, Math.round(ch * px)); if (nw === w && nh === h) return false;
    w = canvas.width = nw; h = canvas.height = nh; [G, ...(q1 || []), ...(q2 || [])].forEach(drop); G = target(w, h, 2, true); const a = [Math.ceil(w / 4), Math.ceil(h / 4)], b = [Math.ceil(w / 10), Math.ceil(h / 10)]; q1 = [target(...a), target(...a)]; q2 = [target(...b), target(...b)]; return true;
  }
  /** Gives back the memory of the picture while the scene cannot be seen; resize() makes it again. */
  const park = () => { if (!G) return; [G, ...q1, ...q2].forEach(drop); G = q1 = q2 = null; w = h = canvas.width = canvas.height = 1; };
  const v3 = (u, c) => u && gl.uniform3f(u, c[0], c[1], c[2]);
  const skyUniforms = (u, s) => { for (const k of ['Night', 'Indigo', 'Plum', 'Orange', 'Amber', 'Sun']) v3(u['u' + k], C[k.toLowerCase()]); gl.uniform2f(u.uSunDir, Math.sin(s.sunAz), Math.cos(s.sunAz)); gl.uniform3f(u.uSunV, Math.sin(s.sunAz) * Math.cos(s.sunEl), Math.cos(s.sunAz) * Math.cos(s.sunEl), Math.sin(s.sunEl)); gl.uniform1f(u.uDawn, s.dawn); };
  const bind = (i, t, u) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); };

  /** s: { cam: {x, y, dist, pitch, bearing, shiftX, shiftY}, t, front: {naples, cadiz}, arc, route, dawn, sunAz, sunEl, fade } */
  function paint(s) {
    if (!G || gl.isContextLost()) return null;
    const cam = s.cam, L = lens(cam, w / h, opts.fov || .62), D = cam.dist, ln = (a, b) => Math.min(1, Math.max(0, (Math.log(D) - Math.log(a)) / (Math.log(b) - Math.log(a))));
    const city = opts.only === 'europe' ? 0 : 1 - ln(60, 420), far = ln(26, 190), fogK = .16 + .1 * (1 - far), T = [cam.x, cam.y], near = Object.values(cities).sort((a, b) => Math.hypot(a.at[0] - T[0], a.at[1] - T[1]) - Math.hypot(b.at[0] - T[0], b.at[1] - T[1]))[0] || none;
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.f); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.ALWAYS);
    /* sky, sea, land */
    let p = P.bg; gl.useProgram(p.p); skyUniforms(p.u, s); v3(p.u.uF, L.F); v3(p.u.uR, L.R); v3(p.u.uU, L.U); gl.uniform4f(p.u.uLens, ...L.tan); v3(p.u.uEye, L.e); gl.uniform2f(p.u.uCity, ...near.at); gl.uniform2f(p.u.uTarget, ...T); gl.uniform2f(p.u.uEuro, ...euroC);
    gl.uniform1f(p.u.uT, s.t); gl.uniform1f(p.u.uDist, D); gl.uniform1f(p.u.uNear, city); gl.uniform1f(p.u.uCitySize, CITY); gl.uniform1f(p.u.uEuroSize, euroS); gl.uniform1f(p.u.uPx, px); v3(p.u.uLand, C.land); v3(p.u.uSea, C.sea); v3(p.u.uCoast, C.coast); gl.uniform1f(p.u.uPaper, C.paper ? 1 : 0);
    bind(0, near.mask, p.u.uMask); bind(1, euroMask, p.u.uMaskE); bind(2, waves, p.u.uWave); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LEQUAL);
    const off = near.at.map((v, i) => v - T[i]), Z = opts.relief || 1.7;
    if (city > 0 && near.ter) { p = P.ter; gl.useProgram(p.p); skyUniforms(p.u, s); gl.uniformMatrix4fv(p.u.uVP, false, L.m); gl.uniform3f(p.u.uOff, ...off, 0); gl.uniform1f(p.u.uZ, Z); v3(p.u.uEye, L.e); v3(p.u.uLand, C.land); v3(p.u.uLine, C.hill); gl.uniform1f(p.u.uPaper, C.paper ? 1 : 0); gl.uniform1f(p.u.uDist, D); gl.uniform1f(p.u.uFront, s.front[near.id]); gl.uniform1f(p.u.uGain, city); gl.uniform1f(p.u.uPx, px); gl.uniform1f(p.u.uShow, 1 - ln(30, 140)); gl.uniform1f(p.u.uCut, ln(10.2, 17)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(near.ter.v); gl.drawElements(gl.TRIANGLES, near.ter.n, gl.UNSIGNED_INT, 0); }
    /* lights */
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (far > 0 && !only) { p = P.pt; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, L.m); gl.uniform1f(p.u.uDist, D); gl.uniform1f(p.u.uPx, px); gl.uniform1f(p.u.uT, s.t); gl.uniform1f(p.u.uFogK, fogK); gl.uniform1f(p.u.uGain, far); gl.uniform1f(p.u.uClose, 1 - ln(520, 2200)); gl.uniform3f(p.u.uOff, -T[0], -T[1], 0); v3(p.u.uCol, C.town); v3(p.u.uCol2, C.town2); gl.bindVertexArray(towns.v); gl.drawArrays(gl.POINTS, 0, towns.n); }
    p = P.seg; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, L.m); gl.uniform2f(p.u.uRes, w, h); gl.uniform1f(p.u.uDist, D); gl.uniform1f(p.u.uPx, px); gl.uniform1f(p.u.uT, s.t); gl.uniform1f(p.u.uFogK, fogK); gl.uniform1f(p.u.uWide, opts.wide || 1); gl.uniform1f(p.u.uEdge, opts.edge || 2.2);
    v3(p.u.uStreet, C.street); v3(p.u.uMain, C.main); v3(p.u.uPulse, C.pulse); v3(p.u.uCoast, C.coast); v3(p.u.uArc, C.arc);
    const lines = (o, x, y, z, gain, head = 0, tail = 0) => { gl.uniform1f(p.u.uTail, tail); gl.uniform3f(p.u.uOff, x, y, 0); gl.uniform1f(p.u.uZ, z); gl.uniform1f(p.u.uGain, gain); gl.uniform1f(p.u.uHead, head); gl.bindVertexArray(o.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.n); };
    const look = { street: C.street, main: C.main, lines: 1, lamps: .9, rest: 22, ...(opts.looks || {})[near.id] }, thin = city * Math.min(1, (look.rest / D) ** .75); // from high up the streets crowd together: less light each, so that they keep their colour
    if (city > 0) { v3(p.u.uStreet, look.street); v3(p.u.uMain, look.main); gl.uniform1f(p.u.uFront, s.front[near.id]); lines(near.seg, ...off, Z, thin * look.lines); }
    if (city > 0) { p = P.lamp; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, L.m); gl.uniform3f(p.u.uOff, ...off, 0); gl.uniform1f(p.u.uDist, D); gl.uniform1f(p.u.uPx, px); gl.uniform1f(p.u.uT, s.t); gl.uniform1f(p.u.uZ, Z); gl.uniform1f(p.u.uFront, s.front[near.id]); gl.uniform1f(p.u.uGain, thin * look.lamps); gl.uniform1f(p.u.uFogK, fogK * 1.3); v3(p.u.uCol, C.lamp); gl.bindVertexArray(near.lamp.v); gl.drawArrays(gl.POINTS, 0, near.lamp.n); p = P.seg; gl.useProgram(p.p); }
    if (far > 0 && shores) lines(shores, -T[0], -T[1], 1, ln(60, 300) * .5);
    gl.uniform1f(p.u.uFogK, .02); gl.disable(gl.DEPTH_TEST);
    if (s.arc > 0 && s.arcGain !== 0 && flightArc) lines(flightArc, -T[0], -T[1], 1, s.arcGain ?? Math.max(.25, ln(20, 200)), s.arc, s.arcFrom || 0);
    if (s.route > 0 && layers.route) lines(layers.route, -T[0], -T[1], 1, far * (s.routeGain ?? 1), s.route);
    if (s.over) s.over({ gl, L, D, T, off, Z, px, w, h, fogK, lines, near, seg: P.seg }); // more lights, drawn by the caller (the panels of the home page do)
    /* glow */
    gl.disable(gl.BLEND); p = P.blur; gl.useProgram(p.p); gl.bindVertexArray(null);
    const blur = (src, dst, dx, dy, i = 0) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); bind(0, src.t[i], p.u.t); gl.uniform2f(p.u.d, dx / src.w, dy / src.h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    blur(G, q1[0], 1.6, 0, 1); blur(q1[0], q1[1], 0, 1.15); blur(q1[1], q1[0], 1.15, 0); blur(q1[0], q1[1], 0, 1.6); blur(q1[1], q2[0], 1.3, 0); blur(q2[0], q2[1], 0, 1.3); blur(q2[1], q2[0], 2.4, 0); blur(q2[0], q2[1], 0, 2.4);
    p = P.mix; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.useProgram(p.p); bind(0, G.t[0], p.u.g); bind(1, G.t[1], p.u.s); bind(2, q1[1].t[0], p.u.b1); bind(3, q2[1].t[0], p.u.b2); gl.uniform1f(p.u.uBloom, C.bloom ?? opts.bloom ?? 1); gl.uniform1f(p.u.uFade, s.fade ?? 1); gl.uniform1f(p.u.uPaper, C.paper ? 1 : 0); v3(p.u.uNight, C.night); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return L.m;
  }
  /** Some versions of Safari's engine show a picture only when the next one is there: the last one before a rest is drawn again, two frames later. */
  let rest = 0; const draw = (s) => { cancelAnimationFrame(rest); rest = requestAnimationFrame(() => { rest = requestAnimationFrame(() => paint(s)); }); return paint(s); };
  const later = gl.getExtension('KHR_parallel_shader_compile'); yield () => later && !gl.isContextLost() && Object.values(L).some(([p]) => !gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR));
  for (const k in L) P[k] = check(L[k]);
  return { fov: opts.fov || .62, draw, resize, park, cities, setRoute, gl, kit: { gl, P, attr, segs, quad, arc }, get size() { return [w, h, px]; }, get scale() { return scale; }, set scale(v) { scale = v; w = 0; } };
}
