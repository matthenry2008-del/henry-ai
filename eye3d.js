// Henry AI Consulting: live 3D eye. Plain WebGL2, no libraries.
// Needs logo-data.js first. makeEye(canvas,options) returns null if WebGL2 is missing, so the caller can keep the still picture.
// options: light (for white backgrounds), logo (rest in the exact logo pose instead of looking around)
function makeEye(canvas,opt={}){
const LT=opt.light?1:0,LG=HENRY_LOGO,GAP=2.5;
const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false});
if(!gl)return null;
const EXT=1.3,D=4.6; // half-width of the view in globe radii, camera distance

const COMMON=`#version 300 es
precision highp float;
const float D=4.6,EXT=1.3;
const vec3 LIGHTB=vec3(.561,.706,1.),FIB=vec3(.612,.765,1.),SKY=vec3(.298,.604,1.),BLUE=vec3(.184,.502,.929),NAVY=vec3(.078,.129,.239),ORANGE=vec3(1.,.416,0.),INK=vec3(.02,.027,.051);
const vec3 L=normalize(vec3(-.5,.62,.6));uniform float lt;
float box(vec3 r,vec3 L,vec2 half_,float soft){vec3 X=normalize(cross(vec3(0,1,0),L)),Y=cross(L,X);float k=dot(r,L);if(k<.05)return 0.;vec2 p=abs(vec2(dot(r,X),dot(r,Y))/k)-half_;float d=length(max(p,0.))+min(max(p.x,p.y),0.);return smoothstep(soft,-soft,d);}
`;
const QUAD=`#version 300 es
in vec2 c;out vec2 uv;void main(){uv=c*1.3;gl_Position=vec4(c,0,1);}`;

// Halo and dark glass, drawn first
const BACK=COMMON+`in vec2 uv;out vec4 o;
void main(){float R=D/sqrt(D*D-1.),d=length(uv)/R;
 float e=max(d-1.,0.),edge=smoothstep(1.3,1.12,length(uv));
 float halo=(.42*exp(-e*22.)+.2*exp(-e*7.))*edge*smoothstep(.99,1.01,d);
 float in_=smoothstep(1.006,.994,d);
 float lit=clamp(.5+.5*dot(normalize(vec3(uv,1.2)),L),0.,1.);
 vec3 body=mix(vec3(.012,.025,.055),vec3(.055,.125,.25),lit*lit);
 vec4 dark=vec4(SKY*halo,halo*.6)*(1.-in_)+vec4(body,1.)*.8*in_;
 vec2 g=uv/R;float a=length(g-vec2(-.2,.3))/1.4,s=length(g-vec2(-.2,.3))/1.5;
 vec3 w=mix(mix(vec3(1),vec3(.933,.953,.98),smoothstep(0.,.7,a)),vec3(.725,.78,.855),smoothstep(.7,1.,a));w=mix(w,NAVY,.35*smoothstep(.6,1.,s));
 o=mix(dark,vec4(w,1)*in_,lt);}`;

// Glass surface light, drawn between the far and near halves of the network
const GLASS=COMMON+`in vec2 uv;out vec4 o;
void main(){vec3 ro=vec3(0,0,D),rd=normalize(vec3(uv,-D));float b=dot(ro,rd),h=b*b-(D*D-1.);if(h<0.){o=vec4(0);return;}
 vec3 n=ro+rd*(-b-sqrt(h));float f=1.-max(dot(n,-rd),0.);
 float rim=pow(f,3.)*.55,spec=box(reflect(rd,n),L,vec2(.34,.2),.12)*.2;
 float key=pow(max(dot(n,L),0.),5.)*.12;
 vec3 c=SKY*(rim+key)+vec3(.8,.9,1.)*spec;o=mix(vec4(c,(rim+spec)*.35),vec4(NAVY*rim*.45+vec3(spec*1.6),rim*.45+spec*1.6),lt)*smoothstep(0.,.03,h);}`;

const LINE_V=`#version 300 es
precision highp float;
in vec2 c;in vec3 a,b;in vec4 col,meta;uniform mat3 R;uniform float px;
out vec4 vc;out vec2 q;out float face;flat out vec4 vm;flat out float hw;
const float D=4.6,EXT=1.3;
void main(){vec3 A=R*a,B=R*b;float ka=D/(D-A.z),kb=D/(D-B.z);vec2 pa=A.xy*ka,pb=B.xy*kb;
 vec2 d=pb-pa;float l=max(length(d),1e-5);d/=l;vec2 n=vec2(-d.y,d.x);
 float t=c.x;vec3 P=mix(A,B,t);float w=max(meta.x*mix(ka,kb,t),px*.45);hw=w;float g=w+px*1.2;
 vec2 p=mix(pa,pb,t)+n*c.y*g;q=vec2(t,c.y*g);vc=col;vm=meta;face=P.z*D-dot(P,P);gl_Position=vec4(p/EXT,0,1);}`;
const LINE_F=`#version 300 es
precision highp float;
in vec4 vc;in vec2 q;in float face;flat in vec4 vm;flat in float hw;uniform float px,side,T,pulse,lt;out vec4 o;
void main(){if(face*side<0.)discard;
 float aa=smoothstep(hw+px*.7,hw-px*.7,abs(q.y));
 float al=vc.a*(side>0.?.5+.4*smoothstep(0.,3.,face):mix(.26,.2,lt));
 vec3 c=vc.rgb;
 if(pulse>.5){float head=fract(T*vm.w+vm.w*97.)*(vm.z+2.5),d=head-(vm.y+q.x);float k=d<0.?smoothstep(-.12,0.,d):exp(-d*1.15);al=k*(side>0.?1.:.35);c=mix(c,vec3(1),(.5-.4*lt)*k*step(d,.25));}
 al*=aa;o=vec4(c*al,al);}`;

const NODE_V=`#version 300 es
precision highp float;
in vec2 c;in vec3 a;in vec4 col;uniform mat3 R;uniform float px;out vec2 q;out vec3 vc;out float face;flat out float r;
const float D=4.6,EXT=1.3;
void main(){vec3 A=R*a;float k=D/(D-A.z);r=max(col.a*k,px);float g=r+px*1.5;q=(c*vec2(2,1)-vec2(1,0))*g;vc=col.rgb;face=A.z*D-dot(A,A);gl_Position=vec4((A.xy*k+q)/EXT,0,1);}`;
const NODE_F=`#version 300 es
precision highp float;
in vec2 q;in vec3 vc;in float face;flat in float r;uniform float px,side;out vec4 o;
void main(){if(face*side<0.)discard;float d=length(q),al=smoothstep(r+px*.7,r-px*.7,d);
 vec2 u=q/r;vec3 n=vec3(u,sqrt(max(1.-dot(u,u),0.)));float l=max(dot(n,normalize(vec3(-.5,.62,.6))),0.);
 vec3 c=vc*(.62+.5*l)+vec3(1)*pow(l,22.)*.55*smoothstep(.012,.024,r);
 al*=side>0.?.95:.3;o=vec4(c*al,al);}`;

// Beads of light that ride at the head of each pulse
const SPARK_F=`#version 300 es
precision highp float;
in vec2 q;in vec3 vc;in float face;flat in float r;uniform float px,lt;out vec4 o;
void main(){float d=length(q)/r;float g=smoothstep(1.,0.,d);g*=g;float core=smoothstep(.34,.2,d),k=face>0.?1.:.35;
 vec3 c=mix(vc,vec3(1),core*(.85-.45*lt));float a=max(g*.75,core)*k;o=vec4(c*a,a*mix(.45,1.,lt));}`;

// Iris, pupil and the glass dome over them, traced per pixel so they stay sharp and have real depth
const IRIS=(COMMON+`in vec2 uv;out vec4 o;uniform mat3 R;uniform float px,T,P;
const float Z0=.866,A=.5,H=.22,RC=(A*A+H*H)/(2.*H),ZC=Z0+H-RC,N=FN.;uniform highp sampler2D fib;uniform vec3 dt[DN],glint;uniform float logo;
vec3 h3(float k){return fract(sin(vec3(k*12.9898+1.3,k*78.233+4.1,k*37.719+2.7))*43758.5453);}
vec4 fibers(vec2 s,float fw){float r=length(s),t=atan(s.y,s.x),a=(t+3.14159265)/6.2831853*N,u=(r-P)/(1.-P);vec4 z=vec4(0);
 for(float i=-2.;i<=2.;i++){float k=mod(floor(a)+i,N);vec4 q=texelFetch(fib,ivec2(int(k),0),0);float e=t-q.x;e=abs(e-6.2831853*floor(e/6.2831853+.5));if(e>1.)continue;
  float d=sin(e)*r,w=max(.0125,fw*.6),r0=(q.y-.36)/.64,r1=(q.z-.36)/.64,h=h3(k).y;
  float al=smoothstep(w+fw,w-fw,d)*smoothstep(r0-.012,r0+.012,u)*smoothstep(r1+.012,r1-.012,u);
  vec3 c=q.w>1.5?ORANGE:q.w>.5?BLUE*1.12:FIB;
  float w1=fract(T*.16+h*5.),run=exp(-abs(u-(1.05-w1*1.3))*16.);
  c+=vec3(.5,.7,1.)*run*.55;c*=.82+.28*(1.-d/w);
  z=mix(z,vec4(c,1),al*.95);}
 return z;}
float dots(vec2 s,float kind,float size,float fw){float m=0.;if(length(s)<.5||length(s)>1.1)return m;for(int i=0;i<DN;i++)if(dt[i].z==kind)m=max(m,smoothstep(size+fw,size-fw,length(s-dt[i].xy)));return m;}
float digits(vec2 s){s*=9.;float col=floor(s.x);s.y+=T*(.5+.5*h3(col).x)+h3(col).y*9.;vec2 f=fract(s)-.5;float b=h3(floor(s.y)*7.+col*31.).z;
 float one=smoothstep(.09,.04,abs(f.x))*smoothstep(.36,.31,abs(f.y)),zero=smoothstep(.09,.04,abs(length(f*vec2(1.5,1.))-.29));return (b<.5?one:zero)*(.4+.6*h3(b*91.).x);}
void main(){vec3 ro=vec3(0,0,D),rd=normalize(vec3(uv,-D)),lo=ro*R,ld=rd*R;
 float b=dot(lo,ld),h=b*b-(D*D-1.);vec4 res=vec4(0);
 if(h>0.){vec3 p=lo+ld*(-b-sqrt(h));float an=max(acos(clamp(p.z,-1.,1.))-.5236,0.);float g=.5*exp(-an*11.)+.2*exp(-an*4.);g*=smoothstep(0.,.06,h);res=mix(vec4(BLUE*g*.75,g*.55),vec4(NAVY,1.)*g*.45,lt);}
 vec3 C=vec3(0,0,ZC),oc=lo-C;float b2=dot(oc,ld),dd=dot(oc,oc)-b2*b2,h2=max(RC*RC-dd,0.);
 vec3 q=lo+ld*(-b2-sqrt(h2));float fz=max(fwidth(q.z),1e-4);
 float cov=smoothstep(RC+px*.7,RC-px*.7,sqrt(max(dd,0.)))*smoothstep(-.7,.7,(q.z-Z0)/fz);
 if(cov>.001){vec3 n=(q-C)/RC,rf=refract(ld,n,.8);
  #define AT(dz) ((q+rf*(((dz)-q.z)/rf.z)).xy/A)
  vec2 s=AT(Z0-.11),f=AT(Z0-.07),w=AT(Z0-.045),v=AT(Z0-.02),u=AT(Z0-.09);
  float fw=clamp(.6*length(fwidth(f)),.002,.03);vec3 Ll=L*R;
  float r=length(s);
  vec3 c=mix(BLUE*1.12,NAVY,smoothstep(.45,1.06,r));
  float ring=clamp(exp(-(r-P)*10.),0.,1.);c=mix(c,ORANGE,ring*.95);
  c*=mix(.86,1.3,logo)+.42*dot(s,-Ll.xy);
  c*=1.-.3*fibers(f+Ll.xy*.035,fw*3.).a;
  vec4 fb=fibers(f,fw);fb.rgb*=mix(.95,1.15,logo)+.2*dot(f,-Ll.xy);c=mix(c,fb.rgb,fb.a);
  c=mix(c,c*.45,dots(w+Ll.xy*.04,1.,.036,.02));
  c=mix(c,ORANGE*1.02,dots(w,1.,.034,fw));
  c*=1.-.45*dots(v+Ll.xy*.045,0.,.043,.02);
  c=mix(c,vec3(1),dots(v,0.,.04,fw));
  float ru=length(u),pm=smoothstep(P+fw,P-fw,ru);vec2 dp=AT(Z0-.55);
  vec3 pc=INK+SKY*digits(dp)*.3*(1.-logo)*smoothstep(P,P*.4,ru)+ORANGE*.35*smoothstep(P*.82,P,ru)*(.5+.5*dot(normalize(u+1e-4),-Ll.xy));
  c=mix(c,pc,pm);
  c=mix(c,NAVY*.5,smoothstep(.97,1.03,r));
  float qr=length(q.xy)/A,lim=smoothstep(.925,.95,qr);vec2 qn=q.xy/max(length(q.xy),1e-4);
  c=mix(c,NAVY*(.85+.75*max(dot(qn,Ll.xy),0.))+SKY*.5*smoothstep(.985,1.,qr)*max(dot(qn,Ll.xy)+.35,0.),lim);
  vec3 nv=R*n,rr=reflect(rd,nv);float fr=pow(1.-max(dot(nv,-rd),0.),3.5);
  c+=SKY*fr*.7;
  float hi=box(rr,normalize(glint),vec2(.17,.06),.17);hi=smoothstep(.02,.14,hi);c=mix(c,vec3(1),hi*.92);
  vec3 L2=normalize(vec3(.55,-.5,.65));c+=vec3(.6,.8,1.)*smoothstep(.975,.992,dot(rr,L2))*.28;
  res=mix(res,vec4(c,1),cov);}
 o=res;}`).replace('FN.',LG.f.length/4+'.').replaceAll('DN',LG.d.length/3);

function prog(v,f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
 gl.linkProgram(p);const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n)}return{p,u}}

// ---- Network: the logo's own points and links, put back onto the sphere they were drawn from
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255),COL=(LT?['#14213D','#2F80ED','#B8F000','#FF6A00']:['#8FB4FF','#4C9AFF','#B8F000','#FF6A00']).map(hex);
const HOME=[.335,.165]; // the direction the logo's eye looks: yaw right, pitch up
const chunk=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o};
function network(){
 const RS=D/Math.sqrt(D*D-1),RIM=.84,cy=Math.cos(HOME[0]),sy=Math.sin(HOME[0]),cp=Math.cos(HOME[1]),sp=Math.sin(HOME[1]);
 // screen position in the logo -> point on the sphere, near or far side, turned so the iris faces +z
 const place=(x,y,front)=>{const u=x/LG.r*RS*.9999,v=y/LG.r*RS*.9999,A=u*u+v*v+D*D,dis=D**4-A*(D*D-1);let p;
  if(dis<0)p=[u,v,0];else{const t=(D*D-(front?1:-1)*Math.sqrt(dis))/A;p=[u*t,v*t,D-D*t]}
  const X=p[0]*cy-p[2]*sy,Z=p[0]*sy+p[2]*cy;return[X,p[1]*cp-Z*sp,p[1]*sp+Z*cp]};
 const N=chunk(LG.n,4),Q=N.map(n=>place(n[0],n[1],n[2])),lines=[],nodes=[],pulses=[],routes=[],near=Q.map(()=>[]);
 const line=(A,p,q,c,al,w,s=0,t=0,v=0)=>A.push(...p,...q,...COL[c],al,w,s,t,v);
 for(const[a,b,c]of chunk(LG.e,3)){if(Q[a][2]>RIM&&Q[b][2]>RIM)continue;near[a].push(b);near[b].push(a);line(lines,Q[a],Q[b],c,c?1:LT?.6:.8,c?.0125:.0058)}
 for(const[x0,y0,x1,y1,x2,y2,c]of chunk(LG.a,7)){let o;for(let k=0;k<=30;k++){const t=k/30,m=(a,b,d)=>a*(1-t)**2+2*b*t*(1-t)+d*t*t,p=place(m(x0,x1,x2),m(y0,y1,y2),1).map(v=>v*1.004);if(o&&Math.max(p[2],o[2])<RIM+.04)line(lines,o,p,c,.8,.0052);o=p}}
 Q.forEach((p,i)=>{if(p[2]<RIM+.02)nodes.push(...p,...COL[N[i][3]],N[i][3]?.04:.0185)});
 // Pulses: some run from the back of the globe into the iris, the rest hop between the colored points
 const hot=Q.map((_,i)=>i).filter(i=>N[i][3]&&near[i].length&&Q[i][2]<RIM),any=a=>a[rnd()*a.length|0],back=Q.map((_,i)=>i).filter(i=>Q[i][2]<.1&&near[i].length);
 const hop=(a,b)=>{const from={[a]:-1},q=[a];for(const k of q){if(k===b)break;for(const n of near[k])if(from[n]===undefined&&Q[n][2]<RIM){from[n]=k;q.push(n)}}if(from[b]===undefined)return[];const o=[];for(let k=b;k!==-1;k=from[k])o.unshift(k);return o};
 for(let r=0;r<46;r++){let path;
  if(r%5<2){let k=any(back);path=[k];while(Q[k][2]<RIM&&path.length<14){const o=near[k].filter(x=>!path.includes(x));if(!o.length)break;k=o.sort((x,y)=>Q[y][2]-Q[x][2])[rnd()<.72?0:Math.min(1,o.length-1)];path.push(k)}}
  else path=hop(any(hot),any(hot));
  if(path.length<3||path.length>14)continue;
  const n=path.length-1,v=(1.5+rnd()*1.1)/(n+GAP),c=[2,3,2,3,1][routes.length%5];routes.push({path,n,v,c});
  for(let i=1;i<=n;i++)line(pulses,Q[path[i-1]],Q[path[i]],c,1,.0125,i-1,n,v)}
 return{lines,nodes,pulses,routes,Q}}
const G=network(),SP=new Float32Array(G.routes.length*7);

let PR,VA;
function init(){
 PR={back:prog(QUAD,BACK),glass:prog(QUAD,GLASS),iris:prog(QUAD,IRIS),line:prog(LINE_V,LINE_F),node:prog(NODE_V,NODE_F),spark:prog(NODE_V,SPARK_F)};
 const tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,LG.f.length/4,1,0,gl.RGBA,gl.FLOAT,new Float32Array(LG.f));for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
 const buf=d=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);return b};
 const full=buf([-1,-1,1,-1,-1,1,1,1]),strip=buf([0,-1,1,-1,0,1,1,1]);
 const vao=(p,corner,data,spec)=>{const v=gl.createVertexArray();gl.bindVertexArray(v);const at=(n,b,s,st,o,d)=>{const l=gl.getAttribLocation(p.p,n);if(l<0)return;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,st*4,o*4);gl.vertexAttribDivisor(l,d)};
  at('c',corner,2,2,0,0);if(data){const st=spec.reduce((a,s)=>a+s[1],0),b=buf(data);let o=0;for(const[n,s]of spec){at(n,b,s,st,o,1);o+=s}v.n=data.length/st;v.b=b}return v};
 const LS=[['a',3],['b',3],['col',4],['meta',4]];
 VA={back:vao(PR.back,full),glass:vao(PR.glass,full),iris:vao(PR.iris,full),lines:vao(PR.line,strip,G.lines,LS),pulses:vao(PR.line,strip,G.pulses,LS),nodes:vao(PR.node,strip,G.nodes,[['a',3],['col',4]]),sparks:vao(PR.spark,strip,SP,[['a',3],['col',4]])};
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.DEPTH_TEST)}
init();
canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
canvas.addEventListener('webglcontextrestored',init);

const mul=(a,b)=>{const o=[];for(let c=0;c<3;c++)for(let r=0;r<3;r++)o.push(a[r]*b[c*3]+a[r+3]*b[c*3+1]+a[r+6]*b[c*3+2]);return o}; // column-major
const rx=a=>[1,0,0,0,Math.cos(a),Math.sin(a),0,-Math.sin(a),Math.cos(a)],ry=a=>[Math.cos(a),0,-Math.sin(a),0,1,0,Math.sin(a),0,Math.cos(a)],rz=a=>[Math.cos(a),Math.sin(a),0,-Math.sin(a),Math.cos(a),0,0,0,1];

const REST=opt.logo?HOME:[.72,-.03],DOT=chunk(LG.d,3);
const eye={live:true,yaw:REST[0],pitch:REST[1],pupil:opt.logo?.31:.36,EXT,_vy:0,_vp:0,_goal:REST.slice(),_next:0,_t:0,
 size(css,dpr){const n=Math.max(2,Math.round(css*dpr));if(canvas.width!==n){canvas.width=canvas.height=n}},
 // look: {x,y} from the eye's centre in eye radii (y down), or null to look around by itself
 step(dt,look){const s=Math.min(dt,.05);eye._t+=s;let g;
  if(look){let y=Math.atan(look.x/1.5),p=Math.atan(-look.y/1.7);g=opt.logo?[HOME[0]+(y-HOME[0])*.75,HOME[1]+(p-HOME[1])*.75]:[y,p]}
  else if(opt.logo)g=HOME;
  else{if(eye._t>eye._next){eye._next=eye._t+1.6+Math.random()*2.6;eye._goal=[.35+Math.random()*.6,(Math.random()-.5)*.6]}g=eye._goal}
  const m=Math.hypot(g[0],g[1]),M=.92,k=m>M?M/m:1,ty=g[0]*k+Math.sin(eye._t*1.3)*.008,tp=g[1]*k+Math.sin(eye._t*1.7)*.007,w=look?10:7.5;
  eye._vy+=(w*w*(ty-eye.yaw)-2*w*.86*eye._vy)*s;eye._vp+=(w*w*(tp-eye.pitch)-2*w*.86*eye._vp)*s;eye.yaw+=eye._vy*s;eye.pitch+=eye._vp*s;
  const near=look?Math.max(0,1-Math.hypot(look.x,look.y)/1.6):0,tpup=(opt.logo?.31:.34)+.13*near+.012*Math.sin(eye._t*.9);eye.pupil+=(tpup-eye.pupil)*Math.min(1,s*5)},
 // where the pupil is on screen, in eye radii (y down)
 pupilAt(){const z=.95,x=Math.sin(eye.yaw)*Math.cos(eye.pitch)*z,y=-Math.sin(eye.pitch)*z,k=D/(D-Math.cos(eye.yaw)*Math.cos(eye.pitch)*z);return[x*k,y*k]},
 draw(){if(gl.isContextLost())return;const W=canvas.width,px=2*EXT/W,Ri=mul(ry(eye.yaw),rx(-eye.pitch)),Rn=mul(Ri,rz(opt.logo?0:eye._t*.022)),T=eye._t+20;
  gl.viewport(0,0,W,W);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  const quad=(n,f)=>{gl.useProgram(PR[n].p);gl.uniform1f(PR[n].u.lt,LT);f&&f(PR[n].u);gl.bindVertexArray(VA[n]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
  const inst=(p,v,side,pulse)=>{const u=PR[p].u;gl.useProgram(PR[p].p);gl.uniformMatrix3fv(u.R,false,Rn);gl.uniform1f(u.px,px);gl.uniform1f(u.side,side);gl.uniform1f(u.lt,LT);if(p=='line'){gl.uniform1f(u.T,T);gl.uniform1f(u.pulse,pulse)}gl.bindVertexArray(VA[v]);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,VA[v].n)};
  quad('back');
  for(const s of[-1,1]){inst('line','lines',s,0);if(eye.live)inst('line','pulses',s,1);inst('node','nodes',s);if(s<0)quad('glass')}
  if(eye.live){let k=0;for(const r of G.routes){const x=(T*r.v+r.v*97)%1*(r.n+GAP),i=Math.min(r.n-1,Math.floor(x)),f=x-i,A=G.Q[r.path[i]],B=G.Q[r.path[i+1]],on=x<r.n;for(let j=0;j<3;j++)SP[k++]=on?A[j]+(B[j]-A[j])*f:0;SP[k++]=COL[r.c][0];SP[k++]=COL[r.c][1];SP[k++]=COL[r.c][2];SP[k++]=on?.062:0}
   gl.bindBuffer(gl.ARRAY_BUFFER,VA.sparks.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,SP);inst('spark','sparks',0)}
  const P=eye.pupil,dt=[];for(const[a,q,c]of DOT){const e=P+(q-.36)/.64*(1-P);dt.push(e*Math.cos(a),e*Math.sin(a),c)}
  quad('iris',u=>{gl.uniformMatrix3fv(u.R,false,Ri);gl.uniform1f(u.px,px);gl.uniform1f(u.T,T);gl.uniform1f(u.P,P);gl.uniform1f(u.logo,opt.logo?1:0);gl.uniform3fv(u['dt[0]'],dt);gl.uniform3f(u.glint,...(opt.logo?[-.34,.78,.62]:[.42,.72,.6]))})}};
return eye}
