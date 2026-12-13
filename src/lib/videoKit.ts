// Mon Videos: kit de dibujo cinematográfico que recibe cada escena como K (séptimo parámetro).
// La IA compone con estas piezas (cielos, montañas, agua, nubes, luz, partículas, cámara, personajes, fotos)
// en vez de dibujar todo con figuras sueltas. Es JavaScript puro que corre dentro del iframe aislado.
// Todo depende de t (sin estado entre cuadros) y escala con W y H.

export const VIDEO_KIT = String.raw`
const K=(function(){
let ctx=null,W=0,H=0,T=0;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,k)=>a+(b-a)*k;
const ease={in:k=>k*k*k,out:k=>1-Math.pow(1-k,3),inOut:k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,sine:k=>-(Math.cos(Math.PI*k)-1)/2};
const h=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const h2=(x,y)=>h(x*57.31+y*131.7);
function noise(x,y=0){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
 return lerp(lerp(h2(xi,yi),h2(xi+1,yi),u),lerp(h2(xi,yi+1),h2(xi+1,yi+1),u),v)}
function fbm(x,y=0,o=5){let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*noise(x*f,y*f);f*=2;a*=.5}return s}
function hex(c){if(typeof c!=="string")return[255,255,255];c=c.trim();if(c[0]==="#"){if(c.length===4)c="#"+c[1]+c[1]+c[2]+c[2]+c[3]+c[3];const n=parseInt(c.slice(1,7),16);return[n>>16&255,n>>8&255,n&255]}
 const m=c.match(/\d+(\.\d+)?/g);return m?[+m[0],+m[1],+m[2]]:[255,255,255]}
function rgba(c,a=1){const[r,g,b]=hex(c);return "rgba("+r+","+g+","+b+","+a+")"}
function mix(a,b,k){const A=hex(a),B=hex(b);return "rgb("+A.map((x,i)=>Math.round(lerp(x,B[i],clamp(k)))).join(",")+")"}
function shade(c,k){return k>=0?mix(c,"#ffffff",k):mix(c,"#000000",-k)}
// Paletas listas: cielo arriba, cielo horizonte, luz, sombra.
const PAL={dia:["#3a8ee6","#bfe3ff","#fff6d5","#2b4a6b"],atardecer:["#2a1b4d","#ff8a5c","#ffd27a","#3b1d3a"],noche:["#050817","#1c2a55","#cfe3ff","#02030a"],
 amanecer:["#3b5ba9","#ffc4a3","#fff0c9","#3a3a5a"],tormenta:["#1d2430","#56606e","#cfd8e3","#0f1218"],magia:["#1a0b3d","#b44cff","#ffd6ff","#120726"],
 bosque:["#6fb0d8","#d9f0e4","#fff3c4","#1f3b2a"],espacio:["#000005","#0b0b2a","#ffffff","#000000"],playa:["#1f8fd6","#c8ecff","#fff3c2","#0b4f6c"]};
function begin(c,t,w,hh){ctx=c;T=t;W=w;H=hh}
// ── Fondo ──
function sky(top,bottom,hor=.75){const g=ctx.createLinearGradient(0,0,0,H*hor);g.addColorStop(0,top);g.addColorStop(1,bottom);ctx.fillStyle=g;ctx.fillRect(-W,-H,W*3,H*3)}
function glow(x,y,r,color,a=1){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rgba(color,a));g.addColorStop(.35,rgba(color,a*.35));g.addColorStop(1,rgba(color,0));ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}
function sun(x,y,r,color="#fff3c4",halo=4){glow(x,y,r*halo,color,.55);ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();glow(x,y,r*1.6,"#ffffff",.5)}
function moon(x,y,r,color="#eef3ff"){glow(x,y,r*5,color,.25);ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();
 ctx.fillStyle=rgba("#9aa6c4",.35);for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(x+(h(i)-.5)*r*1.2,y+(h(i+9)-.5)*r*1.2,r*(.1+h(i+3)*.18),0,7);ctx.fill()}}
function stars(n=200,seed=1,horizon=1){for(let i=0;i<n;i++){const x=h(i*3+seed)*W,y=h(i*7+seed)*H*horizon,tw=.5+.5*Math.sin(T*(1+h(i)*3)+i);
 ctx.fillStyle=rgba("#ffffff",.25+.75*tw*h(i+2));const s=(h(i+5)<.06?2.2:1.1)*Math.max(1,W/1280);ctx.fillRect(x,y,s,s)}}
function rays(x,y,color="#fff3c4",a=.18,n=9){ctx.save();ctx.globalCompositeOperation="lighter";for(let i=0;i<n;i++){const an=Math.PI*.15+i/n*Math.PI*.7+Math.sin(T*.4+i)*.04,len=Math.max(W,H)*1.4,w=.04+h(i)*.05;
 const g=ctx.createLinearGradient(x,y,x+Math.cos(an)*len,y+Math.sin(an)*len);g.addColorStop(0,rgba(color,a));g.addColorStop(1,rgba(color,0));ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,y);
 ctx.lineTo(x+Math.cos(an-w)*len,y+Math.sin(an-w)*len);ctx.lineTo(x+Math.cos(an+w)*len,y+Math.sin(an+w)*len);ctx.fill()}ctx.restore()}
function clouds(y,n=6,color="#ffffff",speed=.02,seed=1,scale=1,a=.9){for(let i=0;i<n;i++){const s=(.6+h(i+seed)*.8)*scale*W*.12;let x=((h(i*5+seed)*1.4+T*speed*(.5+h(i)))%1.4)*W*1.25-W*.2;const cy=y*H+(h(i*3+seed)-.5)*H*.12;
 for(let k=0;k<7;k++){const ox=(k-3)*s*.38,oy=-Math.sin(k/6*Math.PI)*s*.35+(h(k+i)-.5)*s*.1,r=s*(.35+Math.sin(k/6*Math.PI)*.3);const g=ctx.createRadialGradient(x+ox,cy+oy,0,x+ox,cy+oy,r);
 g.addColorStop(0,rgba(color,a));g.addColorStop(.6,rgba(color,a*.6));g.addColorStop(1,rgba(color,0));ctx.fillStyle=g;ctx.fillRect(x+ox-r,cy+oy-r,r*2,r*2)}}}
// ── Paisaje ──
function ridge(base,height,color,seed=1,rough=3,par=0,top=null){const off=T*par*W;ctx.beginPath();ctx.moveTo(-W*.1,H*1.1);
 for(let x=-W*.1;x<=W*1.1;x+=W/160){const n=fbm((x+off)/W*rough+seed*10,seed,5);ctx.lineTo(x,H*base-n*H*height)}ctx.lineTo(W*1.1,H*1.1);ctx.closePath();
 const g=ctx.createLinearGradient(0,H*(base-height),0,H*base+H*.1);g.addColorStop(0,top||shade(color,.18));g.addColorStop(1,color);ctx.fillStyle=g;ctx.fill()}
function mountains(base=.7,color="#3d4f75",haze="#bfe3ff",layers=3,seed=1){for(let i=0;i<layers;i++){const k=i/(Math.max(1,layers-1));
 ridge(base+k*.12,.35-k*.15,mix(haze,color,.35+k*.65),seed+i*1.7,2.5+i,.004*(i+1),i===0?mix("#ffffff",color,.55):null)}}
function hills(base=.8,color="#4f8a3a",layers=2,seed=3){for(let i=0;i<layers;i++)ridge(base+i*.08,.12,shade(color,-i*.18),seed+i,1.2,.01*(i+1))}
function ground(y=.85,color="#3f6b2f",top=null){const g=ctx.createLinearGradient(0,H*y,0,H);g.addColorStop(0,top||shade(color,.15));g.addColorStop(1,shade(color,-.35));ctx.fillStyle=g;ctx.fillRect(-W,H*y,W*3,H*2)}
function grass(y=.86,color="#4f8f3a",density=1,wind=1){ctx.lineCap="round";const n=Math.round(W/5*density);for(let i=0;i<n;i++){const x=h(i)*W*1.1-W*.05,bh=H*(.025+h(i+3)*.05),sw=Math.sin(T*1.6*wind+x*.01)*bh*.35*wind;
 ctx.strokeStyle=shade(color,(h(i+7)-.5)*.5);ctx.lineWidth=Math.max(1,W/700);ctx.beginPath();ctx.moveTo(x,H*y+h(i+1)*H*.1);ctx.quadraticCurveTo(x+sw*.3,H*y-bh*.5+h(i+1)*H*.1,x+sw,H*y-bh+h(i+1)*H*.1);ctx.stroke()}}
function water(y=.72,color="#1f6fa8",sky2="#bfe3ff",shine="#ffffff"){const g=ctx.createLinearGradient(0,H*y,0,H);g.addColorStop(0,mix(sky2,color,.45));g.addColorStop(1,shade(color,-.45));ctx.fillStyle=g;ctx.fillRect(-W,H*y,W*3,H*2);
 for(let i=0;i<90;i++){const yy=H*y+Math.pow(h(i),1.6)*H*(1-y),len=W*(.02+h(i+4)*.08)*(1+(yy-H*y)/H*3),x=((h(i*2)+T*.01*(1+h(i)))%1)*W*1.2-W*.1,a=.12+.3*(.5+.5*Math.sin(T*2+i));
 ctx.fillStyle=rgba(shine,a*(1-(yy-H*y)/(H*(1-y))*.6));ctx.fillRect(x,yy,len,Math.max(1,H/360))}}
function reflect(x,y,w,color,a=.5){for(let i=0;i<14;i++){const yy=y+i*H*.012,ww=w*(1-i/16)*(1+.15*Math.sin(T*3+i));ctx.fillStyle=rgba(color,a*(1-i/14));ctx.fillRect(x-ww/2,yy,ww,H*.006)}}
function tree(x,y,s,color="#24452c",kind="pino",sway=1){const a=Math.sin(T*1.2+x*.01)*.03*sway;ctx.save();ctx.translate(x,y);ctx.rotate(a);
 ctx.fillStyle=shade(color,-.4);ctx.fillRect(-s*.05,-s*.25,s*.1,s*.25);
 if(kind==="pino"){for(let i=0;i<3;i++){const w=s*(.42-i*.1),yy=-s*(.2+i*.25);ctx.fillStyle=shade(color,i*.08);ctx.beginPath();ctx.moveTo(-w,yy);ctx.lineTo(w,yy);ctx.lineTo(0,yy-s*.4);ctx.fill()}}
 else if(kind==="palma"){ctx.strokeStyle=shade(color,-.3);ctx.lineWidth=s*.06;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(s*.1,-s*.5,0,-s);ctx.stroke();ctx.fillStyle=color;
  for(let i=0;i<7;i++){const an=i/7*Math.PI*2+Math.sin(T+i)*.05;ctx.beginPath();ctx.ellipse(Math.cos(an)*s*.25,-s+Math.sin(an)*s*.1,s*.3,s*.06,an,0,7);ctx.fill()}}
 else{for(let i=0;i<5;i++){ctx.fillStyle=shade(color,(i%3)*.08);ctx.beginPath();ctx.arc((h(i)-.5)*s*.35,-s*.45-(h(i+3))*s*.3,s*(.2+h(i+5)*.08),0,7);ctx.fill()}}ctx.restore()}
function forest(base=.8,n=14,color="#24452c",kind="pino",seed=2,size=.18){for(let i=0;i<n;i++){const x=h(i*3+seed)*W*1.1-W*.05,s=H*size*(.6+h(i+seed)*.7);tree(x,H*base+h(i+1)*H*.03,s,shade(color,(h(i+4)-.5)*.2),kind)}}
// ── Luz, clima y partículas ──
function particles(kind="polvo",n=120,color=null,seed=1){for(let i=0;i<n;i++){const r=h(i+seed),q=h(i*3+seed),z=.4+h(i*7+seed)*.8;let x,y,s,c;
 if(kind==="lluvia"){x=((r*1.2+T*.08)%1.2)*W-W*.1;y=((q+T*1.6*z)%1)*H;ctx.strokeStyle=rgba(color||"#cfe3ff",.35*z);ctx.lineWidth=Math.max(1,W/1300);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-W*.004,y+H*.035*z);ctx.stroke();continue}
 if(kind==="nieve"){x=r*W+Math.sin(T*.8+i)*W*.02;y=((q+T*.08*z)%1)*H;s=W/500*z*2;c=color||"#ffffff";ctx.fillStyle=rgba(c,.8*z);ctx.beginPath();ctx.arc(x,y,s,0,7);ctx.fill();continue}
 if(kind==="chispas"){const life=(T*.6+r)%1;x=W*.5+(q-.5)*W*.6*life;y=H*(1-life*.9);s=W/400*(1-life);glow(x,y,s*6,color||"#ffb347",1-life);continue}
 if(kind==="luciernagas"){x=r*W+Math.sin(T*.7+i)*W*.04;y=q*H*.8+H*.15+Math.cos(T*.5+i*2)*H*.03;const a=.5+.5*Math.sin(T*3+i*5);glow(x,y,W/90,color||"#e8ff8a",a);continue}
 if(kind==="petalos"||kind==="hojas"||kind==="confeti"){x=((r+T*.05*z)%1.1)*W-W*.05+Math.sin(T+i)*W*.02;y=((q+T*.12*z)%1.1)*H-H*.05;const an=T*2+i;ctx.save();ctx.translate(x,y);ctx.rotate(an);
  ctx.fillStyle=color||(kind==="petalos"?"#ffb7d5":kind==="hojas"?["#d9822b","#b94e1f","#e8b23a"][i%3]:["#ff5c8a","#ffd23f","#3bceac","#5f6cff"][i%4]);
  ctx.beginPath();ctx.ellipse(0,0,W/180*z,W/400*z*Math.abs(Math.cos(an)),0,0,7);ctx.fill();ctx.restore();continue}
 if(kind==="burbujas"){x=r*W+Math.sin(T+i)*W*.01;y=H-((q+T*.1*z)%1.1)*H;s=W/120*z;ctx.strokeStyle=rgba(color||"#e6fbff",.6);ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,s,0,7);ctx.stroke();continue}
 x=((r+T*.01*z)%1)*W;y=((q+Math.sin(T*.3+i)*.02)%1)*H;ctx.fillStyle=rgba(color||"#fff3c4",.25*z);ctx.beginPath();ctx.arc(x,y,W/700*z*2,0,7);ctx.fill()}}
function fog(y=.7,color="#ffffff",a=.35){const g=ctx.createLinearGradient(0,H*(y-.15),0,H*(y+.15));g.addColorStop(0,rgba(color,0));g.addColorStop(.5,rgba(color,a));g.addColorStop(1,rgba(color,0));ctx.fillStyle=g;ctx.fillRect(-W,H*(y-.2),W*3,H*.4)}
function lightning(x,seed,a=1){if(a<=0)return;ctx.save();ctx.strokeStyle=rgba("#e8f0ff",a);ctx.lineWidth=W/500;ctx.shadowColor="#9fc0ff";ctx.shadowBlur=20;ctx.beginPath();let px=x,py=0;ctx.moveTo(px,py);
 for(let i=0;i<12;i++){px+=(h(i+seed)-.5)*W*.06;py+=H*.06;ctx.lineTo(px,py)}ctx.stroke();ctx.restore();ctx.fillStyle=rgba("#dfe8ff",a*.25);ctx.fillRect(0,0,W,H)}
// ── Objetos y personajes ──
function sphere(x,y,r,color,light=[-.4,-.5]){const g=ctx.createRadialGradient(x+light[0]*r,y+light[1]*r,r*.05,x,y,r);g.addColorStop(0,shade(color,.55));g.addColorStop(.55,color);g.addColorStop(1,shade(color,-.6));
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}
function planet(x,y,r,color="#d98b4b",ring=false,ringColor="#e8d3a8"){glow(x,y,r*1.6,color,.25);if(ring){ctx.save();ctx.strokeStyle=rgba(ringColor,.7);ctx.lineWidth=r*.12;ctx.beginPath();ctx.ellipse(x,y,r*1.9,r*.45,-.3,Math.PI,2*Math.PI);ctx.stroke();ctx.restore()}
 sphere(x,y,r,color);ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.clip();for(let i=0;i<5;i++){ctx.fillStyle=rgba(shade(color,(h(i)-.5)*.5),.35);ctx.fillRect(x-r,y-r+i*r*.42+Math.sin(T*.3+i)*r*.05,r*2,r*.16)}ctx.restore();
 if(ring){ctx.save();ctx.strokeStyle=rgba(ringColor,.8);ctx.lineWidth=r*.12;ctx.beginPath();ctx.ellipse(x,y,r*1.9,r*.45,-.3,0,Math.PI);ctx.stroke();ctx.restore()}}
function shadow(x,y,w,a=.35){const g=ctx.createRadialGradient(x,y,0,x,y,w);g.addColorStop(0,rgba("#000000",a));g.addColorStop(1,rgba("#000000",0));ctx.save();ctx.translate(x,y);ctx.scale(1,.25);ctx.translate(-x,-y);ctx.fillStyle=g;ctx.fillRect(x-w,y-w,w*2,w*2);ctx.restore()}
// Conejito de peluche (la mascota de Clan Peluche). pose: "parado" | "saltando" | "caminando" | "saludando".
function bunny(x,y,s,color="#ffffff",pose="parado",dir=1,accent="#ff9eb5"){const hop=pose==="saltando"?Math.abs(Math.sin(T*Math.PI*1.6))*s*.6:pose==="caminando"?Math.abs(Math.sin(T*Math.PI*3))*s*.08:Math.sin(T*2)*s*.02;
 shadow(x,y,s*.6*(1-hop/(s*1.5)),.3);ctx.save();ctx.translate(x,y-hop);ctx.scale(dir,1);const sq=pose==="saltando"?1+Math.sin(T*Math.PI*3.2)*.06:1;ctx.scale(1/sq,sq);
 const fur=(cx,cy,rx,ry,c)=>{const g=ctx.createRadialGradient(cx-rx*.3,cy-ry*.4,rx*.1,cx,cy,Math.max(rx,ry));g.addColorStop(0,shade(c,.3));g.addColorStop(.7,c);g.addColorStop(1,shade(c,-.25));ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,7);ctx.fill()};
 const ear=Math.sin(T*3)*.08;for(const e of[-1,1]){ctx.save();ctx.translate(e*s*.16,-s*1.02);ctx.rotate(e*.18+ear*e);fur(0,-s*.3,s*.12,s*.34,color);ctx.fillStyle=rgba(accent,.7);ctx.beginPath();ctx.ellipse(0,-s*.28,s*.06,s*.24,0,0,7);ctx.fill();ctx.restore()}
 fur(0,-s*.35,s*.42,s*.4,color);fur(0,-s*.88,s*.32,s*.28,color);
 const arm=pose==="saludando"?Math.sin(T*8)*.5-1.2:pose==="caminando"?Math.sin(T*Math.PI*3)*.4:.2;ctx.save();ctx.translate(s*.32,-s*.5);ctx.rotate(arm);fur(0,s*.12,s*.09,s*.16,color);ctx.restore();
 ctx.save();ctx.translate(-s*.32,-s*.5);ctx.rotate(pose==="caminando"?-arm:-.2);fur(0,s*.12,s*.09,s*.16,color);ctx.restore();
 const leg=pose==="caminando"?Math.sin(T*Math.PI*3)*s*.06:0;fur(-s*.17+leg,-s*.03,s*.15,s*.09,color);fur(s*.17-leg,-s*.03,s*.15,s*.09,color);
 const blink=(T*1.3%3)<.12?.15:1;ctx.fillStyle="#2a2030";for(const e of[-1,1]){ctx.beginPath();ctx.ellipse(e*s*.11,-s*.92,s*.045,s*.06*blink,0,0,7);ctx.fill();if(blink>.5){ctx.fillStyle="#ffffff";ctx.beginPath();ctx.arc(e*s*.11+s*.015,-s*.94,s*.015,0,7);ctx.fill();ctx.fillStyle="#2a2030"}}
 ctx.fillStyle=rgba(accent,.55);for(const e of[-1,1]){ctx.beginPath();ctx.ellipse(e*s*.2,-s*.82,s*.06,s*.035,0,0,7);ctx.fill()}
 ctx.fillStyle=accent;ctx.beginPath();ctx.ellipse(0,-s*.84,s*.035,s*.025,0,0,7);ctx.fill();ctx.strokeStyle="#2a2030";ctx.lineWidth=s*.015;ctx.beginPath();ctx.arc(-s*.03,-s*.8,s*.03,.2,2.6);ctx.arc(s*.03,-s*.8,s*.03,.5,2.9);ctx.stroke();
 ctx.restore()}
function house(x,y,s,wall="#e8d8c0",roof="#b8433a",light=false){shadow(x,y,s*.7,.3);ctx.fillStyle=wall;ctx.fillRect(x-s*.5,y-s*.6,s,s*.6);ctx.fillStyle=roof;ctx.beginPath();ctx.moveTo(x-s*.6,y-s*.6);ctx.lineTo(x,y-s*1.05);ctx.lineTo(x+s*.6,y-s*.6);ctx.fill();
 ctx.fillStyle=shade(wall,-.45);ctx.fillRect(x-s*.1,y-s*.32,s*.2,s*.32);ctx.fillStyle=light?"#ffd27a":shade("#7fb3d5",-.1);for(const e of[-1,1])ctx.fillRect(x+e*s*.3-s*.09,y-s*.48,s*.18,s*.14);if(light)for(const e of[-1,1])glow(x+e*s*.3,y-s*.41,s*.3,"#ffd27a",.35)}
function car(x,y,s,color="#e8463c",dir=1){shadow(x,y,s*.8,.35);ctx.save();ctx.translate(x,y);ctx.scale(dir,1);const b=Math.sin(T*20)*s*.005;ctx.translate(0,b);
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-s*.7,-s*.12);ctx.lineTo(-s*.65,-s*.32);ctx.lineTo(-s*.3,-s*.35);ctx.lineTo(-s*.15,-s*.55);ctx.lineTo(s*.3,-s*.55);ctx.lineTo(s*.5,-s*.35);ctx.lineTo(s*.72,-s*.3);ctx.lineTo(s*.72,-s*.12);ctx.closePath();ctx.fill();
 ctx.fillStyle=rgba("#cfe8ff",.85);ctx.beginPath();ctx.moveTo(-s*.1,-s*.36);ctx.lineTo(-s*.02,-s*.5);ctx.lineTo(s*.26,-s*.5);ctx.lineTo(s*.4,-s*.36);ctx.fill();
 for(const wx of[-.42,.45]){ctx.save();ctx.translate(wx*s,-s*.12);ctx.rotate(T*12);ctx.fillStyle="#1b1b1f";ctx.beginPath();ctx.arc(0,0,s*.14,0,7);ctx.fill();ctx.strokeStyle="#9aa0a8";ctx.lineWidth=s*.02;ctx.beginPath();ctx.moveTo(-s*.07,0);ctx.lineTo(s*.07,0);ctx.moveTo(0,-s*.07);ctx.lineTo(0,s*.07);ctx.stroke();ctx.restore()}
 glow(s*.72,-s*.25,s*.2,"#fff3c4",.7);ctx.restore()}
// ── Fotos de la persona (img[i]) con movimiento tipo documental ──
function photo(im,{x=0,y=0,w=W,h=H,zoom=[1,1.12],pan=[[0,0],[0,0]],fit="cover",t0=0,t1=8,radius=0,frame=null}={}){if(!im||!im.width||im.width<2)return;const k=ease.sine(clamp((T-t0)/(t1-t0)));
 const z=lerp(zoom[0],zoom[1],k),px=lerp(pan[0][0],pan[1][0],k),py=lerp(pan[0][1],pan[1][1],k);const sc=(fit==="contain"?Math.min(w/im.width,h/im.height):Math.max(w/im.width,h/im.height))*z;
 const dw=im.width*sc,dh=im.height*sc;ctx.save();ctx.beginPath();if(radius&&ctx.roundRect)ctx.roundRect(x,y,w,h,radius);else ctx.rect(x,y,w,h);ctx.clip();
 ctx.drawImage(im,x+(w-dw)/2+px*w,y+(h-dh)/2+py*h,dw,dh);ctx.restore();if(frame){ctx.strokeStyle=frame;ctx.lineWidth=Math.max(4,W/160);if(radius&&ctx.roundRect){ctx.beginPath();ctx.roundRect(x,y,w,h,radius);ctx.stroke()}else ctx.strokeRect(x,y,w,h)}}
// ── Texto ──
function title(text,{x=W/2,y=H*.5,size=.08,color="#ffffff",t0=.5,t1=7.5,font="700",align="center",glowColor=null}={}){const a=clamp((T-t0)/.6)*clamp((t1-T)/.6);if(a<=0)return;ctx.save();ctx.globalAlpha=a;
 const px=Math.round(Math.min(W,H)*size);ctx.font=font+" "+px+"px system-ui,-apple-system,Segoe UI,Roboto,sans-serif";ctx.textAlign=align;ctx.textBaseline="middle";
 ctx.shadowColor=glowColor||"rgba(0,0,0,.55)";ctx.shadowBlur=px*.4;ctx.fillStyle=color;ctx.fillText(text,x,y+(1-ease.out(clamp((T-t0)/.8)))*px*.6);ctx.restore()}
// ── Cámara y tomas ──
// camera({zoom:[1,1.2],pan:[[0,0],[-.05,0]],t0:0,t1:8,shake:0}) mueve todo lo que se dibuja después (usa dentro de ctx.save()/ctx.restore()).
function camera({zoom=[1,1.1],pan=[[0,0],[0,0]],t0=0,t1=8,shake=0,rotate=0}={}){const k=ease.inOut(clamp((T-t0)/(t1-t0))),z=lerp(zoom[0],zoom[1],k);
 ctx.translate(W/2,H/2);ctx.scale(z,z);ctx.rotate(rotate*k);ctx.translate(-W/2+lerp(pan[0][0],pan[1][0],k)*W+(shake?(noise(T*8,1)-.5)*shake*W*.02:0),-H/2+lerp(pan[0][1],pan[1][1],k)*H+(shake?(noise(T*8,7)-.5)*shake*H*.02:0))}
// shots([2.5,5.5]) → {i: número de toma (0,1,2…), k: avance 0→1 dentro de la toma, local: segundos dentro de la toma, fade: 0→1 cerca del corte}.
function shots(cuts){let i=0;while(i<cuts.length&&T>=cuts[i])i++;const a=i?cuts[i-1]:0,b=i<cuts.length?cuts[i]:8;const fade=Math.min(clamp((T-a)/.35),clamp((b-T)/.35));return{i,k:clamp((T-a)/(b-a)),local:T-a,fade:i===0?clamp((b-T)/.35):i===cuts.length?clamp((T-a)/.35):fade}}
function fadeBlack(a){if(a<=0)return;ctx.fillStyle=rgba("#000000",clamp(a));ctx.fillRect(-W,-H,W*3,H*3)}
function grade(color="#ff9a3c",a=.12,mode="soft-light"){ctx.save();ctx.globalCompositeOperation=mode;ctx.fillStyle=rgba(color,a);ctx.fillRect(0,0,W,H);ctx.restore()}
return{begin,clamp,lerp,ease,noise,fbm,rand:h,rgba,mix,shade,PAL,sky,glow,sun,moon,stars,rays,clouds,ridge,mountains,hills,ground,grass,water,reflect,tree,forest,particles,fog,lightning,sphere,planet,shadow,bunny,house,car,photo,title,camera,shots,fadeBlack,grade};
})();
// Acabado de cine para todos los videos: viñeta y grano fino (el grano se prepara una sola vez).
const POST=(function(){let grain=null;return function(ctx,t,W,H){
 if(!grain){grain=document.createElement("canvas");grain.width=256;grain.height=256;const g=grain.getContext("2d"),d=g.createImageData(256,256);for(let i=0;i<d.data.length;i+=4){const v=Math.random()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}g.putImageData(d,0,0)}
 ctx.save();ctx.setTransform(1,0,0,1,0,0);const v=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.35,W/2,H/2,Math.max(W,H)*.75);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(0,0,0,.42)");ctx.fillStyle=v;ctx.fillRect(0,0,W,H);
 ctx.globalAlpha=.045;ctx.globalCompositeOperation="overlay";const ox=(t*997%256)|0,oy=(t*613%256)|0;ctx.translate(-ox,-oy);ctx.fillStyle=ctx.createPattern(grain,"repeat");ctx.fillRect(0,0,W+256,H+256);ctx.restore()}})();
`;
