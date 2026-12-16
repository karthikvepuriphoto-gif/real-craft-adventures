// Real Craft Adventures: aircraft crashes + Aircraft Repair Workshop (kid-friendly)
(function boot(){
const B=window.BW; if(!B){ if((boot.n=(boot.n||0)+1)<200) setTimeout(boot,50); return; }
const {THREE,scene,VEH,solid,groundTop,get,set,P,toast}=B;
const HTL=B.HT==="lincoln";
const SH={x0:-57,x1:-49,z0:-43,z1:-42,bay:{x:-52.5,z:-38.5},pad:{x0:-56,x1:-50,z0:-40,z1:-37}};
const built={ok:false};
function labelMesh(txt,w,h,bg){const c=document.createElement("canvas");c.width=512;c.height=Math.round(512*h/w);const g=c.getContext("2d");
  g.fillStyle=bg||"#ff6f00";g.fillRect(0,0,c.width,c.height);g.lineWidth=14;g.strokeStyle="#fff";g.strokeRect(7,7,c.width-14,c.height-14);
  g.fillStyle="#fff";g.font="bold "+Math.round(c.height*.5)+"px sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(txt,c.width/2,c.height/2+2);
  return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),side:THREE.DoubleSide}))}
function buildShop(){
  if(built.ok||(B.away&&B.away())) return;
  if(built.g){scene.remove(built.g);built.g=null}
  for(let x=SH.x0-1;x<=SH.x1+1;x++)for(let z=SH.z0-1;z<=SH.pad.z1+1;z++){for(let y=1;y<B.H;y++)if(get(x,y,z))set(x,y,z,0);set(x,0,z,1)}
  // clear trees in front of the bay so the workshop is easy to see and fly into
  for(let x=SH.x0-3;x<=SH.x1+3;x++)for(let z=SH.pad.z1+1;z<=-20;z++){let tree=false;for(let y=1;y<B.H;y++)if([4,16].includes(get(x,y,z)))tree=true;if(tree)for(let y=1;y<B.H;y++)if([4,16].includes(get(x,y,z)))set(x,y,z,0)}
  // hangar walls (back + sides), open front facing the bay (+z)
  for(let x=SH.x0;x<=SH.x1;x++)for(let z=SH.z0;z<=SH.z1;z++)for(let y=1;y<=4;y++){const wall=(x===SH.x0||x===SH.x1||z===SH.z0);if(wall)set(x,y,z,(y===4)?15:8)}
  for(let x=SH.x0;x<=SH.x1;x++)for(let z=SH.z0;z<=SH.z1;z++)set(x,5,z,15);
  for(let x=SH.x0;x<=SH.x1;x++)for(let z=SH.z0;z<=SH.z1;z++)set(x,0,z,3);
  for(let x=SH.x0;x<=SH.x1;x+=2)set(x,4,SH.z1,12);
  // repair bay pad
  for(let x=SH.pad.x0;x<=SH.pad.x1;x++)for(let z=SH.pad.z0;z<=SH.pad.z1;z++)set(x,0,z,(x===SH.pad.x0||x===SH.pad.x1||z===SH.pad.z0||z===SH.pad.z1)?12:28);
  set(-53,0,-39,15);set(-52,0,-39,15);set(-53,0,-38,15);set(-52,0,-38,15);
  // work bench, tool chest, tires
  set(-56,1,-43+0,4);set(-55,1,-43,4);set(-55,2,-43,7);set(-51,1,-43,34);set(-50,1,-43,7);set(-50,2,-43,12);
  for(let y=1;y<=5;y++){set(-58,y,-43,4);set(-48,y,-43,4)}
  try{B.rebuildNear(250)}catch(e){}
  const g=new THREE.Group(); scene.add(g);
  const lam=c=>new THREE.MeshLambertMaterial({color:c});
  const sign=labelMesh("🔧 REPAIR WORKSHOP 🚁",12,1.7); sign.position.set(-53,7.3,-40.9); g.add(sign);
  const sign2=labelMesh(HTL?"Lincoln  -  Aircraft Repair":"Aircraft Repair",7.5,1,"#1565c0"); sign2.position.set(-53,5.95,-40.85); g.add(sign2);
  const wr=new THREE.Group(); const wm=lam("#eceff1");
  wr.add(new THREE.Mesh(new THREE.BoxGeometry(.38,2.4,.25),wm));
  const head=new THREE.Mesh(new THREE.TorusGeometry(.6,.24,8,16,Math.PI*1.5),wm); head.position.y=1.45; head.rotation.z=Math.PI*.75; wr.add(head);
  wr.position.set(-55.6,6.5,-42.5); wr.rotation.z=-.5; g.add(wr);
  const pr=new THREE.Group(); const pm=lam("#ff7043");
  for(let i=0;i<3;i++){const bl=new THREE.Mesh(new THREE.BoxGeometry(.32,1.7,.08),pm); bl.position.y=.85; const piv=new THREE.Group(); piv.rotation.z=i*Math.PI*2/3; piv.add(bl); pr.add(piv)}
  pr.add(new THREE.Mesh(new THREE.SphereGeometry(.3,10,8),lam("#ffd600")));
  pr.position.set(-50.2,6.8,-42.4); g.add(pr);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.7,1.1,44,12,1,true),new THREE.MeshBasicMaterial({color:"#ffeb3b",transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false}));
  beam.position.set(SH.bay.x,22,SH.bay.z); beam.visible=false; g.add(beam);
  Object.assign(built,{ok:true,g,beam,prop:pr});
}
let tries=0;const bt=setInterval(()=>{tries++; if(tries>6){clearInterval(bt); try{buildShop()}catch(e){console.warn("shop",e)}}},250);
function shopIntact(){return get(-53,5,-42)===15&&get(SH.x0,2,SH.z0)===8&&get(-52,0,-38)===15}
let sigT=0;
function ensureShop(dt){const away=!!(B.away&&B.away());
  if(built.g)built.g.visible=!away;
  if(away||tries<=6)return;
  sigT+=dt; if(sigT<.5)return; sigT=0;
  // loadSlot() copies the fresh base world, so a changed base means the world was reloaded
  if(!built.ok||!shopIntact()){built.ok=false;try{buildShop()}catch(e){console.warn("shop",e)}}
  }

function samples(v){return v.t==="heli"?[[0,0],[1.2,0],[-1.2,0],[0,2],[0,-2.4],[1.1,1.2],[-1.1,1.2]]:[[0,2.4],[0,-2.2],[3.3,.5],[-3.3,.5],[1.6,.5],[-1.6,.5],[0,0]]}
function wpt(v,x,z,a,b){return [x+Math.cos(v.h)*a+Math.sin(v.h)*b, z-Math.sin(v.h)*a+Math.cos(v.h)*b]}
function sideHit(v,x,y,z,prevY){
  for(const [a,b] of samples(v)){const [wx,wz]=wpt(v,x,z,a,b);
    for(const yy of [.3,1.2,2.1]){ if(solid(wx,y+yy,wz)){ const top=groundTop(wx,wz); if(prevY>=top-.45) continue; if(top<=y+.25) continue; return true; } } }
  return false}
function openSpot(x,z,v){
  if(Math.abs(x)>B.OX-3||Math.abs(z)>B.OZ-3)return false;
  const r=v&&v.t==="plane"?3:2;
  for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){const X=Math.floor(x)+dx,Z=Math.floor(z)+dz; if(groundTop(X+.5,Z+.5)>2)return false; if(get(X,0,Z)===18)return false;}
  return true}
function findSafe(v,px,pz,hx,hz){
  const dx=px-hx,dz=pz-hz,dl=Math.hypot(dx,dz);
  for(let k=0;k<=8;k++){const x=dl?px+dx/dl*k*.8:px,z=dl?pz+dz/dl*k*.8:pz; if(openSpot(x,z,v))return [x,z]}
  for(let r=1;r<=24;r+=1)for(let a=0;a<20;a++){const x=px+Math.cos(a/20*Math.PI*2)*r,z=pz+Math.sin(a/20*Math.PI*2)*r; if(openSpot(x,z,v))return [x,z]}
  return [v.x0,v.z0]}
function snd(kind){try{const A=window.AudioContext||window.webkitAudioContext; const ctx=(window.Music&&Music.ctx)||(snd.c=snd.c||new A()); const t0=ctx.currentTime;
  const tone=(f0,f1,d,type,vol,dt0)=>{dt0=dt0||0;const o=ctx.createOscillator(),g=ctx.createGain();o.type=type||"triangle";o.frequency.setValueAtTime(f0,t0+dt0);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t0+dt0+d);g.gain.setValueAtTime(vol||.12,t0+dt0);g.gain.exponentialRampToValueAtTime(.001,t0+dt0+d);o.connect(g);g.connect(ctx.destination);o.start(t0+dt0);o.stop(t0+dt0+d+.02)};
  if(kind==="bonk"){tone(220,60,.28,"square",.16);tone(140,50,.35,"sawtooth",.08,.05);tone(900,300,.12,"triangle",.06)}
  if(kind==="wrench"){tone(1200,800,.06,"square",.06);tone(700,500,.08,"square",.06,.09);tone(1300,900,.06,"square",.05,.2)}
  if(kind==="boing"){tone(300,700,.18,"sine",.1);tone(700,400,.15,"sine",.08,.16)}
  if(kind==="shine"){[880,1108,1318,1760].forEach((f,i)=>tone(f,f*1.01,.18,"sine",.07,i*.08))}
  if(kind==="done"){[523,659,784,1046,1318].forEach((f,i)=>tone(f,f,.22,"triangle",.1,i*.11))}
}catch(e){}}
const parts=[]; const pgeo=new THREE.BoxGeometry(.45,.45,.45);
function puff(x,y,z,cols,n,up){for(let i=0;i<(n||10);i++){const m=new THREE.Mesh(pgeo,new THREE.MeshBasicMaterial({color:cols[i%cols.length],transparent:true}));m.position.set(x+(Math.random()-.5)*1.5,y+Math.random()*1.2,z+(Math.random()-.5)*1.5);scene.add(m);
  parts.push({m,vx:(Math.random()-.5)*4,vy:(up||1.5)+Math.random()*2.5,vz:(Math.random()-.5)*4,life:1+Math.random()*.8,max:1.8})}}
function confetti(x,y,z){puff(x,y+1,z,["#ff1744","#ffea00","#00e676","#2979ff","#f500ff","#ff9100"],70,6)}
function partsStep(dt){for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.life-=dt;p.vy-=3*dt;p.m.position.x+=p.vx*dt;p.m.position.y+=p.vy*dt;p.m.position.z+=p.vz*dt;p.m.material.opacity=Math.max(0,p.life/p.max);p.m.rotation.x+=dt*3;
  if(p.life<=0){scene.remove(p.m);p.m.material.dispose();parts.splice(i,1)}}}
let smokeT=0;
const css=document.createElement("style");css.textContent=[
"#brkMsg{display:none;position:fixed;top:150px;left:0;right:0;margin:auto;width:min(440px,92vw);background:#fff3e0;color:#4e2600;border:4px solid #e65100;border-radius:14px;padding:10px 12px;font-size:11px;line-height:1.7;z-index:20;text-align:center;box-shadow:0 5px 0 rgba(0,0,0,.35)}",
"#brkMsg b{color:#d84315}",
"#towBtn,#fixBtn{display:none;position:fixed;left:0;right:0;bottom:176px;margin:auto;width:fit-content;font-size:13px;color:#fff;border:4px solid #000;padding:14px 18px;border-radius:14px;z-index:22;box-shadow:0 5px 0 #000;animation:pulse 1s infinite alternate}",
"#towBtn{background:#ff9800}#fixBtn{background:#43a047;font-size:15px}",
"#shopArrow{display:none;position:fixed;top:236px;left:0;right:0;margin:auto;width:fit-content;align-items:center;gap:8px;background:#ff6f00;color:#fff;border:3px solid #000;padding:5px 12px;border-radius:22px;font-size:11px;z-index:19;pointer-events:none}",
"#shopArrow b{display:inline-block;font-size:26px;line-height:1}",
"#repOv{display:none;position:fixed;inset:0;background:rgba(20,40,80,.72);z-index:60;align-items:center;justify-content:center;padding:12px}",
"#repOv.on{display:flex}",
"#repCard{background:linear-gradient(160deg,#fffde7,#e1f5fe);color:#222;border:5px solid #000;border-radius:20px;padding:16px;max-width:min(520px,94vw);max-height:92dvh;overflow-y:auto;text-align:center;font-size:12px;line-height:1.6;box-shadow:0 8px 0 rgba(0,0,0,.4)}",
"#repCard h2{margin:4px 0 6px;font-size:16px;color:#e65100}",
"#repSteps{display:flex;flex-direction:column;gap:10px;margin:10px 0}",
"#repSteps button{font-size:13px;padding:14px;border-radius:14px;background:#fff;border:4px solid #000;box-shadow:0 4px 0 #000;min-height:60px}",
"#repSteps button.next{background:#ffeb3b;animation:pulse .8s infinite alternate}",
"#repSteps button.done{background:#c8e6c9;color:#1b5e20}",
"#repSteps button:disabled{opacity:.6}",
"#repProg{font-size:22px;letter-spacing:4px}",
"#repClose{font-size:10px;background:#eee;margin-top:4px}",
"@media (max-height:480px){#brkMsg{top:100px;font-size:9px;padding:6px 8px}#shopArrow{top:170px}#towBtn,#fixBtn{bottom:120px;padding:10px 14px}}"
].join("\n");document.head.appendChild(css);
const mk=(tag,id,html)=>{const e=document.createElement(tag);e.id=id;if(html)e.innerHTML=html;document.body.appendChild(e);return e};
const msgEl=mk("div","brkMsg"), towBtn=mk("button","towBtn","🚚 Tow to Repair Workshop"), fixBtn=mk("button","fixBtn","🔧 Fix it!"), arrow=mk("div","shopArrow","<b>⬆</b><span>🔧 Workshop</span>");
const ov=mk("div","repOv",'<div id="repCard"><div style="font-size:40px">🧑‍🔧🔧</div><h2>'+(HTL?"Lincoln ":"")+'Aircraft Repair Workshop</h2><div id="repWhat"></div><div id="repProg">○○○</div><div id="repSteps"></div><button id="repClose">Close</button></div>');
const stepsEl=ov.querySelector("#repSteps"), progEl=ov.querySelector("#repProg"), whatEl=ov.querySelector("#repWhat");
function press(el,fn){el.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();fn()})}
let repStep=0, repTargets=[];
const names=l=>[...new Set(l.map(v=>v.t==="heli"?"helicopter":"plane"))].join(" and ");
function STEPS(){const plane=repTargets.some(v=>v.t==="plane"),heli=repTargets.some(v=>v.t==="heli");return [
  {ic:"🔧",t:"Wrench the engine",s:"wrench"},
  {ic:"🛠️",t:plane&&heli?"Straighten the rotor & wings":plane?"Straighten the wings":"Straighten the rotor",s:"boing"},
  {ic:"✨",t:"Shine it up!",s:"shine"}]}
function renderRepair(){const S=STEPS();progEl.textContent=S.map((_,i)=>i<repStep?"🟢":"⚪").join("");
  stepsEl.innerHTML="";S.forEach((s,i)=>{const b=document.createElement("button");b.textContent=(i<repStep?"✅ ":"")+s.ic+" "+(i+1)+". "+s.t;b.disabled=i!==repStep;if(i<repStep)b.classList.add("done");if(i===repStep)b.classList.add("next");
    b.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();doStep(i)});stepsEl.appendChild(b)});
  whatEl.innerHTML=repStep>=3?"🎉 <b>All fixed!</b> Your "+names(repTargets)+" can fly again!":"Tap each step to fix your "+repTargets.map(v=>v.t==="heli"?"🚁 helicopter":"✈️ plane").join(" and ")+"! It's free 💛"}
function doStep(i){if(i!==repStep)return;const S=STEPS();snd(S[i].s);repStep++;
  for(const v of repTargets){puff(v.x,v.y+1.5,v.z,i===2?["#fff59d","#fff","#80d8ff"]:["#ffd600","#ffab40","#fff"],16,3); if(i===1)fixLook(v)}
  if(repStep>=3){finishRepair()} renderRepair()}
function fixLook(v){v.g.rotation.set(0,v.h,0);if(v.rotor){v.rotor.rotation.z=0;v.rotor.rotation.x=0}}
// after repair, planes roll out to the clear airport runway (west end), facing east down the runway
const RUNWAY={x:-60,z:-48,h:Math.PI/2};
function rollPlaneToRunway(v){
  const away=!!(B.away&&B.away()); if(away) return;
  let x=RUNWAY.x; // if another aircraft is parked there, use a spot a bit further along
  for(const q of VEH) if(q!==v&&Math.hypot(q.x-x,q.z-RUNWAY.z)<4) x+=7;
  v.x=x; v.z=RUNWAY.z; v.h=RUNWAY.h; v.s=0; v.y=groundTop(v.x,v.z); fixLook(v); syncPos(v);
}
function finishRepair(){for(const v of repTargets){v.broken=false;v.crash=null;fixLook(v);confetti(v.x,v.y+1,v.z)}
  for(const v of repTargets) if(v.t==="plane"){rollPlaneToRunway(v); if(!B.ride()&&Math.hypot(P.x-SH.bay.x,P.z-SH.bay.z)<9){P.x=v.x;P.z=v.z+3.2;P.y=groundTop(P.x,P.z);P.yaw=Math.PI;P.cy=0}}
  for(const v of repTargets) confetti(v.x,v.y+1,v.z);
  snd("done");
  toast(repTargets.some(v=>v.t==="plane")?"🎉 All fixed! The plane is on the runway, ready to take off!":"🎉 All fixed! Shiny and ready to fly!");setTimeout(()=>{ov.classList.remove("on")},1800)}
function openRepair(){repTargets=VEH.filter(v=>v.broken);if(!repTargets.length){toast("🔧 Everything is already fixed! Happy flying!");return}
  repStep=0;renderRepair();ov.classList.add("on");snd("wrench")}
press(ov.querySelector("#repClose"),()=>ov.classList.remove("on"));
function syncPos(v){v.g.position.set(v.x,v.y,v.z); if(B.ride()===v){P.x=v.x;P.z=v.z;P.y=v.y}}
function crash(v,px,pz,py){
  if(v.broken)return;
  const hx=v.x,hz=v.z;
  v.broken=true; v.crash={t:0};
  const [sx,sz]=findSafe(v,px,pz,hx,hz);
  v.x=sx;v.z=sz; v.y=Math.max(groundTop(sx,sz), Math.min(py, groundTop(sx,sz)+6));
  v.s=0; v.spin=0; B.hold.up=0;B.hold.fast=0;
  snd("bonk"); puff(hx,Math.max(py,groundTop(px,pz))+1,hz,["#9e9e9e","#bdbdbd","#ffd600","#ff7043","#fff"],26,3);
  toast("💥 Bonk! Your "+(v.t==="heli"?"helicopter":"plane")+" broke! Let's get it fixed.");
  syncPos(v);
}
function brokenStep(v,dt,t){
  const g=groundTop(v.x,v.z);
  if(v.crash){ v.crash.t+=dt; v.y-=5*dt; if(v.y<=g){v.y=g;v.crash=null} }
  else v.y=g;
  v.s=0;
  if(v.t==="heli"){v.spin=Math.max(0,(v.spin||0)-dt*1.5);v.rotor.rotation.y+=dt*6*v.spin;v.tail.rotation.x+=dt*8*v.spin;v.rotor.rotation.z=.28;v.rotor.rotation.x=.12}
  v.g.rotation.set(v.t==="plane"?.06:0,v.h,v.t==="heli"?.2:.28,"YXZ");
  syncPos(v);
  const hud=document.getElementById("hud"); if(hud)hud.textContent=(v.t==="heli"?"🚁":"✈️")+" 🔧 Broken · take it to the Repair Workshop";
  const cam=B.cam; const D=v.t==="heli"?13:17; const cy=Math.max(v.y+6,groundTop(v.x-Math.sin(v.h)*D,v.z-Math.cos(v.h)*D)+1.5);
  cam.position.lerp(new THREE.Vector3(v.x-Math.sin(v.h)*D,cy,v.z-Math.cos(v.h)*D),Math.min(1,dt*4)); cam.lookAt(v.x,v.y+1.5,v.z);
}
function preStep(v,dt,t){ if(!v||!v.broken) return false; brokenStep(v,dt,t); return true }
function afterLand(v,prevY){
  const g=groundTop(v.x,v.z); if(v.y>=g) return false;
  if(prevY>=g-.45||g<=2){v.y=g;return false}
  crash(v,v._px,v._pz,prevY); return true}
function inBay(x,z){return Math.hypot(x-SH.bay.x,z-SH.bay.z)<5.2}
function placeInBay(list){
  const spots=[[-52.5,-38.5],[-54.5,-38.5],[-50.5,-38.5]];
  list.forEach((v,i)=>{const s=spots[Math.min(i,2)]; v.x=s[0];v.z=s[1];v.y=groundTop(v.x,v.z);v.h=Math.PI/2;v.crash=null;v.s=0;syncPos(v)});  // face east along the open strip so the plane can taxi & take off
}
function tow(){
  const list=VEH.filter(v=>v.broken); if(!list.length)return;
  const go=()=>{ built.ok=built.ok&&shopIntact(); if(!built.ok)buildShop(); if(B.ride())B.exitNow(); placeInBay(list); list.forEach(v=>{v.g.visible=true}); P.x=SH.bay.x;P.z=SH.bay.z+3.4;P.y=groundTop(P.x,P.z);P.vy=0;P.yaw=Math.PI;P.cy=0;
    try{B.rebuildNear(60)}catch(e){} snd("boing"); toast("🚚 Whoosh! Towed to the Repair Workshop!"); setTimeout(openRepair,700);};
  if(B.realm&&B.realm()){ toast("🚚 Towing back to the Repair Workshop…"); B.leaveRealm(); setTimeout(go,500); return; }
  if(B.away&&B.away()){ toast("🚚 Towing home to the Repair Workshop…"); B.flyHome(); let n=0; const w=setInterval(()=>{n++; if(!(B.away&&B.away())||n>60){clearInterval(w);setTimeout(go,600)}},200); return}
  go();
}
press(towBtn,tow); press(fixBtn,openRepair);
let wasInBay=false;
function tick(dt,t){
  partsStep(dt);
  if(built.prop)built.prop.rotation.z+=dt*.8;
  const away=!!(B.away&&B.away());
  ensureShop(dt);
  const realm=!!(B.realm&&B.realm());
  const broken=VEH.filter(v=>v.broken&&(v.g.visible||(!away)));
  const ride=B.ride();
  if(built.beam){built.beam.visible=broken.length>0&&!away; if(built.beam.visible)built.beam.material.opacity=.22+.15*Math.sin(t*4)}
  smokeT+=dt; if(smokeT>.4){smokeT=0; for(const q of broken) if(!q.crash) puff(q.x,q.y+1.8,q.z,["#757575","#9e9e9e","#bdbdbd"],1,.9)}
  for(const q of VEH){ if(!q.broken){ if(q.t==="heli"&&q.rotor&&(q.rotor.rotation.z||q.rotor.rotation.x)){q.rotor.rotation.z=0;q.rotor.rotation.x=0} if(q!==ride&&Math.abs(q.g.rotation.z)>.005)q.g.rotation.set(0,q.h,0) }
    else if(q!==ride){ q.g.rotation.set(q.t==="plane"?.06:0,q.h,q.t==="heli"?.2:.28,"YXZ"); if(q.t==="heli"){q.rotor.rotation.z=.28} q.y=groundTop(q.x,q.z); q.g.position.y=q.y } }
  const settled=broken.every(v=>!v.crash);
  const ovOpen=ov.classList.contains("on");
  if(broken.length&&!ovOpen){ msgEl.style.display="block"; const nm=names(broken); const key=nm+(ride?"r":"w");
    if(msgEl.dataset.k!==key){msgEl.dataset.k=key; msgEl.innerHTML="💥 <b>Oh no! Your "+nm+" broke!</b><br>Take it to the 🔧 Repair Workshop "+(HTL?"in Lincoln":"")+"."+(ride?"<br>Tap <b>🚪 Get out</b> to hop out and walk, or <b>🚚 Tow</b>!":"<br>Tap <b>🚚 Tow</b>, or walk to the workshop!")} }
  else msgEl.style.display="none";
  const px=ride?ride.x:P.x, pz=ride?ride.z:P.z;
  const here=inBay(px,pz)&&!away;
  const bayHasBroken=broken.some(v=>inBay(v.x,v.z));
  const canFix=here&&broken.length>0&&(!ride||ride.broken||bayHasBroken)&&settled;
  fixBtn.style.display=canFix&&!ovOpen?"block":"none";
  towBtn.style.display=broken.length&&!canFix&&!ovOpen&&settled?"block":"none";
  if(here&&!wasInBay&&canFix)openRepair();
  wasInBay=here;
  if(broken.length&&!here&&!ovOpen){arrow.style.display="flex";
    const tx=SH.bay.x,tz=SH.bay.z;
    const h=ride?ride.h:P.yaw; let d=Math.atan2(-(tx-px),-(tz-pz))-h; d=Math.atan2(Math.sin(d),Math.cos(d));
    arrow.firstChild.style.transform="rotate("+(-d)+"rad)"; arrow.lastChild.textContent=(away?"🏠 Fly home to the ":"🔧 Workshop ")+Math.round(Math.hypot(tx-px,tz-pz))+" m";
  } else arrow.style.display="none";
  drawMark();
}
function drawMark(){const mm=document.getElementById("mm"); if(!mm||!built.ok||(B.away&&B.away()))return; const g=mm.getContext("2d"); const S=mm.width/(B.OX*2);
  const x=(B.OX-1-SH.bay.x)*S, y=(B.OZ-1-SH.bay.z)*S; g.font="13px sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText("🔧",x,y)}
B.SHOP={SH,buildShop,sideHit,crash,preStep,afterLand,tick,tow,openRepair,built,inBay,
  broken:()=>VEH.filter(v=>v.broken).map(v=>v.n), state:()=>VEH.map(v=>({n:v.n,t:v.t,x:+v.x.toFixed(2),y:+v.y.toFixed(2),z:+v.z.toFixed(2),broken:!!v.broken,crash:!!v.crash,ground:groundTop(v.x,v.z)})),
  step:()=>repStep, overlay:()=>ov.classList.contains("on")};
})();
