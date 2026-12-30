// Through his eyes: one renderer for the rooms, and one last pass that dirties the picture.
import * as T from '/lib/three.js';
import { small, textures } from '/city/make.js';
import { Auction, Jack, Market, Poker, Wheel } from '/city/eyes.js';

const ROOMS = { market: Market, jack: Jack, poker: Poker, wheel: Wheel, auction: Auction }, tall = innerHeight > innerWidth * 1.05;
export async function rooms(host) {
  await Promise.all(['800 20px Shoulders', '20px Martian', '600 20px Archivo'].map((f) => document.fonts.load(f)));
  const gl = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); let ratio = Math.min(devicePixelRatio, small ? 1.6 : 1.75); gl.setPixelRatio(ratio); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; host.append(gl.domElement); textures();
  const env = (colors) => { const e = new T.Scene(); e.background = new T.Color('#0b080c'); colors.forEach((c, i) => { const a = (i / colors.length) * 6.28, m = new T.Mesh(new T.PlaneGeometry(5, 2.4), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(5), side: T.DoubleSide })); m.position.set(Math.cos(a) * 6, 1.8 + (i % 2) * 2, Math.sin(a) * 6); m.rotation.y = -a + Math.PI / 2; e.add(m); }); const p = new T.PMREMGenerator(gl), t = p.fromScene(e, 0.03).texture; p.dispose(); return t; };
  const rooms = {};
  const LIGHT = { poker: ['#38ffb0', '#ffb347', '#ff3b5f'], market: ['#8dff3a', '#ff7a3a', '#8dff3a'], wheel: ['#ff2f97', '#ffb347', '#ffd257'], jack: ['#ff3b5f', '#ffd257', '#ff2f97'], auction: ['#a070ff', '#ffb347', '#ff5cc0'] };
  const room = (k) => (rooms[k] ??= (() => { const r = new ROOMS[k](tall); r.scene.environment = env(LIGHT[k]); r.scene.environmentIntensity = 0.42; return r; })());
  // ---- the last pass: a cheap lens, glow, scan lines and grain
  const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: small ? 2 : 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), lens = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, size: { value: new T.Vector2(1, 1) }, eyes: { value: 0 }, time: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 size; uniform float eyes, time;
    float r(vec2 a){ return fract(sin(dot(a, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 glow(vec2 p, float l){ vec2 o = exp2(l) / size * .5; return (textureLod(t, p + o, l).rgb + textureLod(t, p - o, l).rgb + textureLod(t, p + vec2(o.x, -o.y), l).rgb + textureLod(t, p + vec2(-o.x, o.y), l).rgb) * .25; }
    vec3 over(vec3 c){ return max(c - .82, 0.); }
    void main(){ vec2 d = v - .5; float k = dot(d, d); vec2 p = .5 + d * (1. + k * mix(.0, .085, eyes)); vec2 s = d * k * mix(.006, .02, eyes);
      vec3 c = vec3(texture2D(t, p + s).r, texture2D(t, p).g, texture2D(t, p - s).b);
      c += over(glow(p, 2.)) * .30 + over(glow(p, 3.5)) * .34 + over(glow(p, 5.)) * .42 + over(glow(p, 6.5)) * .4; c += glow(p, 6.) * .05;
      c *= 1. - smoothstep(.16, .62, k) * mix(.72, .95, eyes); if (eyes > .5) { c *= .86 + .14 * sin(gl_FragCoord.y * 1.5708 / max(1., size.y / 900.)); c = mix(c, c * vec3(.86, 1.06, .92), .6); vec2 e = smoothstep(vec2(.5), vec2(.494), abs(p - .5)); c *= e.x * e.y; }
      c += c * (r(gl_FragCoord.xy + fract(time) * 71.) - .5) * mix(.2, .3, eyes); gl_FragColor = vec4(max(c, 0.), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), quad = new T.Scene(), flat = new T.OrthographicCamera(); quad.add(Object.assign(new T.Mesh(new T.PlaneGeometry(2, 2), lens), { frustumCulled: false }));
  let now = null, right = 0, low = 0, wide = [0, 0], last = performance.now(), slow = 0;
  /** What the panels cover is not wasted: the picture moves out from under them. */
  function fit() { if (!now) return; const w = innerWidth, h = innerHeight; if (wide[0] !== w || wide[1] !== h || wide[2] !== ratio) { wide = [w, h, ratio]; gl.setPixelRatio(ratio); gl.setSize(w, h, false); rt.setSize(Math.round(w * ratio), Math.round(h * ratio)); lens.uniforms.size.value.set(w * ratio, h * ratio); } now.cam.aspect = w / h; now.cam.setViewOffset(w, h, right / 2, low / 2, w, h); }
  function frame(t) {
    requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden || !now) return;
    now.update(dt, t / 1000); lens.uniforms.time.value = t / 1000; lens.uniforms.eyes.value = 1; gl.toneMappingExposure = 1.15 * api.power; gl.setRenderTarget(rt); gl.render(now.scene, now.cam); gl.setRenderTarget(null); gl.render(quad, flat);
    if (dt > 0.042 && dt < 0.1 && ++slow > 80 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.75); slow = 0; fit(); }
  }
  addEventListener('resize', fit); requestAnimationFrame(frame);
  /** Where a point of the room lies on the screen. */
  const see = (p) => { if (!now || !p) return null; const q = p.clone().project(now.cam); return [(q.x * 0.5 + 0.5) * innerWidth, (0.5 - q.y * 0.5) * innerHeight]; };
  const api = { power: 1, room, see, enter(k) { now = k ? room(k) : null; if (now) { now.power = 1; fit(); } }, pad(r, l) { if (r === right && l === low) return; right = r; low = l; fit(); } };
  return api;
}
