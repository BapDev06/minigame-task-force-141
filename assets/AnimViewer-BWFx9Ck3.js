import{a as e,c as t,d as n,i as r,l as i,n as a,o,r as s,s as c,t as l,u}from"./index-X1hJJfeQ.js";async function d(d,f){let p=new r({canvas:d,antialias:!0});p.setPixelRatio(Math.min(window.devicePixelRatio,2)),p.setSize(window.innerWidth,window.innerHeight);let m=new u;m.background=new o(725024),m.add(new e(0xffffff,.8));let h=new c(0xfff1c9,1.1);h.position.set(4,8,5),m.add(h);let g=new t(10,10,2745328,1976635);m.add(g);let _=new i(45,window.innerWidth/window.innerHeight,.1,100);_.position.set(2.4,1.8,3.6),_.lookAt(0,.9,0),await s.getInstance().load();let v=s.getInstance().getClipNames(),y=`cshs`,b=v[0]??`Idle`,x=!0,S=1,C=!1,w=null,T=null,E=()=>{w&&(m.remove(w.root),w.controller?.dispose()),T&&=(m.remove(T),null),w=l.create(y,!0),m.add(w.root),w.controller?.play(b,{loop:!0,timeScale:S}),C&&(T=new n(w.foxGroup),m.add(T))};E(),f.innerHTML=`
    <div class="panel ui-interactive" style="position:fixed;top:12px;left:12px;width:290px;display:flex;flex-direction:column;gap:8px;">
      <div style="font-family:var(--font-display);font-size:24px;color:var(--color-primary);">FOX ANIM VIEWER (?anim=1)</div>
      <label style="font-size:13px;">Vai diễn:
        <select id="av-role" style="width:100%;padding:6px;margin-top:4px;">${Object.keys(a).map(e=>`<option value="${e}">${a[e].label} (${e})</option>`).join(``)}</select>
      </label>
      <label style="font-size:13px;">Animation Clip:
        <select id="av-clip" style="width:100%;padding:6px;margin-top:4px;">${(v.length>0?v:[`Idle`]).map(e=>`<option value="${e}">${e}</option>`).join(``)}</select>
      </label>
      <label style="font-size:13px;">Tốc độ: <span id="av-spd-val">1.0x</span>
        <input id="av-spd" type="range" min="0.1" max="2.5" step="0.1" value="1" style="width:100%;" />
      </label>
      <div class="row-btns">
        <button class="btn btn-primary btn-sm" id="av-play">⏸ DỪNG</button>
        <button class="btn btn-dark btn-sm" id="av-skel">🦴 SKELETON</button>
      </div>
      <a href="?" class="btn btn-cyan btn-sm" style="text-decoration:none;">← VÀO GAME</a>
    </div>
  `,f.querySelector(`#av-role`)?.addEventListener(`change`,e=>{y=e.target.value,E()}),f.querySelector(`#av-clip`)?.addEventListener(`change`,e=>{b=e.target.value,w?.controller?.play(b,{loop:!0,timeScale:S})}),f.querySelector(`#av-spd`)?.addEventListener(`input`,e=>{S=Number(e.target.value);let t=f.querySelector(`#av-spd-val`);t&&(t.textContent=`${S.toFixed(1)}x`),w?.controller?.play(b,{loop:!0,timeScale:S})}),f.querySelector(`#av-play`)?.addEventListener(`click`,e=>{x=!x,e.target.textContent=x?`⏸ DỪNG`:`▶ PHÁT`}),f.querySelector(`#av-skel`)?.addEventListener(`click`,()=>{C=!C,E()}),window.addEventListener(`resize`,()=>{_.aspect=window.innerWidth/window.innerHeight,_.updateProjectionMatrix(),p.setSize(window.innerWidth,window.innerHeight)});let D=performance.now(),O=0,k=e=>{requestAnimationFrame(k);let t=Math.min(.05,(e-D)/1e3);if(D=e,O+=t*.35,_.position.set(Math.sin(O)*3.6,1.8,Math.cos(O)*3.6),_.lookAt(0,.9,0),x&&w){w.controller?.update(t,14,0);for(let e of w.wheels)e.rotation.x-=t*15}p.render(m,_)};requestAnimationFrame(k)}export{d as startAnimViewer};