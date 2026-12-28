// The dead sun over the desk. Each blade of its crown belongs to one member of the crew and burns only while that agent is really working.
const FRAG = `precision mediump float; uniform vec2 res; uniform float t, open, heat, big; uniform float seg[8];
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+vec2(17.,9.);a*=.5;}return s;}
float lit(float k){float s=0.;for(int i=0;i<8;i++){s+=seg[i]*(1.-smoothstep(.0,.62,abs(k-float(i)-.5)));}return s;}
void main(){
 vec2 p=(gl_FragCoord.xy-vec2(res.x*.5,res.y*mix(.1,.46,big)))/res.y; float R=mix(.56,.36,big); p/=R;
 float r=length(p), a=1.-atan(p.y,p.x)/3.14159265, k=a*8., f=fract(k), l=lit(k);
 vec3 ox=vec3(.77,.16,.06), su=vec3(1.,.74,.16), soot=vec3(.043,.035,.031);
 float dust=fbm(p*vec2(1.3,2.6)+vec2(t*.035,-t*.012)), dust2=fbm(p*3.1+vec2(-t*.06,t*.02));
 float halo=exp(-max(r-1.,0.)*1.35);
 vec3 c=soot+ox*halo*(.24+.62*dust)*(.7+heat*.6)+vec3(.5,.22,.06)*exp(-abs(p.y)*3.2)*(.2+.5*dust2)*(.75+.5*heat);
 if(p.y>0.){
  float ray=l*exp(-max(r-1.34,0.)*.9)*(.35+.9*dust2)*smoothstep(1.3,1.5,r); c+=mix(ox,su,.55)*ray*.6;
  float edge=smoothstep(0.,.035,f)*smoothstep(0.,.035,1.-f), blade=smoothstep(1.06,1.075,r)*(1.-smoothstep(1.31,1.325,r))*edge;
  vec3 steel=vec3(.2,.155,.125)*(.45+1.*fbm(p*9.))+ox*.42*smoothstep(1.3,1.05,r);
  c=mix(c,steel,blade*.95); c+=mix(ox,su,smoothstep(.2,1.,l))*blade*l*(.75+.25*sin(t*3.+k*2.));
  float disc=1.-smoothstep(.985,1.,r); c=mix(c,vec3(.012,.009,.008)+vec3(.05,.022,.012)*fbm(p*5.+t*.02),disc);
  c+=mix(ox,su,.35)*smoothstep(.03,.0,abs(r-1.))*(.5+.6*heat);
  float w=mix(.035,.16,open)*sqrt(max(0.,1.-p.y*p.y*1.35)), s=1.-smoothstep(w*.55,w,abs(p.x)); c+=mix(ox,su,.6)*s*disc*(.75+.35*heat)*step(p.y,.86); c+=ox*disc*exp(-abs(p.x)*mix(7.,4.,open))*.42*(.6+heat);
 } else { float g=exp(p.y*7.); c=soot*.75+ox*g*(.12+.3*dust2)*exp(-abs(p.x)*.7)*(.6+heat); }
 c+=(h(gl_FragCoord.xy+t)-.5)*.035; c*=1.-.35*smoothstep(1.6,3.6,abs(p.x)); gl_FragColor=vec4(c,1.);
}`;
export function wake(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }), now = { seg: Array(8).fill(0), open: 0, heat: 0, big: 1 }, want = structuredClone(now), calm = matchMedia('(prefers-reduced-motion: reduce)'); if (!gl) { canvas.parentElement.classList.add('still'); return { set() {} }; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { canvas.parentElement.classList.add('still'); return { set() {} }; }
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); const at = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); const u = (k) => gl.getUniformLocation(pr, k), U = { res: u('res'), t: u('t'), open: u('open'), heat: u('heat'), big: u('big'), seg: u('seg') };
  let last = 0; const paint = (ms) => {
    const w = Math.round(canvas.clientWidth * 0.8), h = Math.round(canvas.clientHeight * 0.8); if (!w || !h) return; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); } const e = calm.matches ? 1 : 0.07; for (const k of ['open', 'heat', 'big']) now[k] += (want[k] - now[k]) * e; now.seg = now.seg.map((x, i) => x + (want.seg[i] - x) * e);
    gl.uniform2f(U.res, w, h); gl.uniform1f(U.t, calm.matches ? 4 : ms / 1000); gl.uniform1f(U.open, now.open); gl.uniform1f(U.heat, now.heat); gl.uniform1f(U.big, now.big); gl.uniform1fv(U.seg, now.seg); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (ms) => { requestAnimationFrame(loop); if (document.hidden) return; const gap = calm.matches ? 500 : want.heat > 0.1 ? 33 : 66; if (ms - last < gap) return; last = ms; paint(ms); }; requestAnimationFrame(loop);
  return { set(x) { Object.assign(want, x); } };
}
