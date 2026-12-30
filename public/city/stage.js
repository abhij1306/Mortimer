// The camera crew: one renderer, one last pass that dirties the picture, and the words that hang over heads.
import * as T from '/game/lib/three.js';
import { small, textures } from '/city/make.js';
import { Strip } from '/city/strip.js';
import { Jack, Market, Poker, Wheel } from '/city/eyes.js';

const ROOMS = { poker: Poker, market: Market, wheel: Wheel, jack: Jack }, tall = innerHeight > innerWidth * 1.05, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function stage(host) {
  await Promise.all(['800 20px Shoulders', '20px Martian', '600 20px Archivo'].map((f) => document.fonts.load(f)));
  const gl = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); let ratio = Math.min(devicePixelRatio, small ? 1.6 : 1.75); gl.setPixelRatio(ratio); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; host.append(gl.domElement); textures();
  const env = (colors) => { const e = new T.Scene(); e.background = new T.Color('#0b080c'); colors.forEach((c, i) => { const a = (i / colors.length) * 6.28, m = new T.Mesh(new T.PlaneGeometry(5, 2.4), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(5), side: T.DoubleSide })); m.position.set(Math.cos(a) * 6, 1.8 + (i % 2) * 2, Math.sin(a) * 6); m.rotation.y = -a + Math.PI / 2; e.add(m); }); const p = new T.PMREMGenerator(gl), t = p.fromScene(e, 0.03).texture; p.dispose(); return t; };
  const strip = new Strip(tall), rooms = {}; strip.scene.environment = env(['#ffb066', '#ff7a3a', '#5a4a8a']); strip.scene.environmentIntensity = 0.55;
  const LIGHT = { poker: ['#38ffb0', '#ffb347', '#ff3b5f'], market: ['#8dff3a', '#ff7a3a', '#8dff3a'], wheel: ['#ff2f97', '#ffb347', '#ffd257'], jack: ['#ff3b5f', '#ffd257', '#ff2f97'] };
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
  let now = strip, at = 'strip', right = 0, low = 0, wide = [0, 0];
  /** What the panels cover is not wasted: the picture moves out from under them. */
  function fit() { const w = innerWidth, h = innerHeight; if (wide[0] !== w || wide[1] !== h || wide[2] !== ratio) { wide = [w, h, ratio]; gl.setPixelRatio(ratio); gl.setSize(w, h, false); rt.setSize(Math.round(w * ratio), Math.round(h * ratio)); lens.uniforms.size.value.set(w * ratio, h * ratio); } now.cam.aspect = w / h; now.cam.setViewOffset(w, h, right / 2, low / 2, w, h); }
  const keys = {}, hold = (e, on) => { const k = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' }[e.key]; if (!k || (on && e.target.closest?.('input,textarea'))) return; keys[k] = on; if (at === 'strip' && strip.follow && on && e.key.startsWith('Arrow')) e.preventDefault(); }; addEventListener('keydown', (e) => hold(e, true)); addEventListener('keyup', (e) => hold(e, false)); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  const tags = new Map(), P = new T.Vector3(); let last = performance.now(), slow = 0, held = false;
  function frame(t) {
    requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden || held) return;
    if (now === strip && strip.follow && api.free) { const go = (keys.up ? 1 : 0) - (keys.down ? 1 : 0), turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); if (go || turn) { strip.steer(turn, go, dt); api.moved?.(); } }
    now.update(dt, t / 1000); lens.uniforms.time.value = t / 1000; lens.uniforms.eyes.value = now === strip ? 0 : 1; gl.toneMappingExposure = now === strip ? 0.95 : 1.15; gl.setRenderTarget(rt); gl.render(now.scene, now.cam); gl.setRenderTarget(null); gl.render(quad, flat); pin();
    if (dt > 0.042 && dt < 0.1 && ++slow > 80 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.75); slow = 0; fit(); }
  }
  function pin() { const lay = []; for (const [el, where] of tags) { const p = where(); if (!p) { el.style.visibility = 'hidden'; continue; } P.copy(p).project(now.cam); if (P.z > 1 || Math.abs(P.x) > 1.5) { el.style.visibility = 'hidden'; continue; } let x = P.x / 2, y = -P.y / 2; if (now !== strip) { const k = 1 / (1 + (x * x + y * y) * 0.085); x *= k; y *= k; } const w = (el.w ??= el.offsetWidth) / 2 + 6, h = (el.h ??= el.offsetHeight); lay.push([el, Math.max(w, Math.min(innerWidth - right - w, (x + 0.5) * innerWidth)), Math.max(h + api.top, Math.min(innerHeight - low - 4, (y + 0.5) * innerHeight)), w, h]); }
    lay.sort((a, b) => b[2] - a[2]); lay.forEach((a, i) => { for (const b of lay.slice(0, i)) if (Math.abs(a[1] - b[1]) < a[3] + b[3] - 8 && a[2] > b[2] - b[4] - 4 && a[2] - a[4] < b[2]) { const up = b[2] - b[4] - 5; if (up >= a[4] + api.top) a[2] = up; else { const way = a[1] < b[1] ? -1 : 1, x = b[1] + way * (a[3] + b[3] - 6); a[1] = x < a[3] || x > innerWidth - right - a[3] ? b[1] - way * (a[3] + b[3] - 6) : x; } } a[0].style.visibility = 'visible'; a[0].style.transform = `translate(${a[1].toFixed(1)}px,${a[2].toFixed(1)}px) translate(-50%,-100%)`; }); }
  addEventListener('resize', fit); fit(); requestAnimationFrame(frame);
  const wipe = document.createElement('div'); wipe.className = 'wipe'; const layer = document.createElement('div'); layer.className = 'tags'; document.body.append(layer, wipe);
  const api = { strip, room, tall, top: tall ? 96 : 118, free: false, get at() { return at; }, get now() { return now; },
    /** How much of the screen the panels take, on the right and at the bottom. */
    pad(r, l) { if (r === right && l === low) return; right = r; low = l; fit(); },
    /** Cuts to another place behind a short dark. */
    async cut(k, f) { wipe.classList.add('on'); await sleep(210); now = k === 'strip' ? strip : room(k); at = k; document.body.classList.toggle('eyes', now !== strip); f?.(); fit(); wipe.classList.remove('on'); },
    tag(el, where) { layer.append(el); tags.set(el, where); return el; }, untag(el) { tags.delete(el); el?.remove(); }, resize(el) { el.w = el.h = null; },
    still(on) { held = on; }, tap(e) { return strip.ground((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); } };
  return api;
}
