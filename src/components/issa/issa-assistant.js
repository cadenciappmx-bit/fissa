/* Fissa · Carga issa-motion.js antes de este archivo. Componente sin red ni persistencia.
   El anfitrión define respond(), actions y suggestions. El ejemplo está separado en demo/.
   Adaptado para el panel de Fissa (src/components/issa/issa.tsx):
   - Punto de quiebre 768 px, el mismo de la barra inferior del panel (md de Tailwind).
   - Tipografías de next/font (--font-inter, --font-sora) con Inter y Sora de respaldo.
   - Disparador externo en el celular: con `issa.trigger = botón` y el atributo `trigger-externo`, el botón propio
     se oculta debajo de 768 px y el foco vuelve al botón de la barra (que va en el 4.º lugar del orden de lectura).
   - Bienvenida sin «IA»: Issa busca en la guía de Fissa, no usa un modelo. */
(() => {
  'use strict';
  if(customElements.get('fissa-issa'))return;
  const template=document.createElement('template');
  template.innerHTML=`<style>
:host{--ink:#142921;--green:#0b6e5b;--pale:#e4f5ee;--border:#dceae4;--z:var(--issa-z,30);--bottom:var(--issa-inset-bottom,24px);--right:var(--issa-inset-right,24px);--inter:var(--font-inter),Inter,system-ui,sans-serif;--sora:var(--font-sora),Sora,var(--font-inter),Inter,sans-serif;font:500 14px/1.45 var(--inter);letter-spacing:-.018em;color:var(--ink);color-scheme:light}
*,*:before,*:after{box-sizing:border-box}
[hidden]{display:none!important}
button,input{font:inherit;letter-spacing:inherit;border:0;color:inherit;outline-offset:3px;-webkit-tap-highlight-color:transparent}
button{cursor:pointer;padding:0;background:transparent}
button:hover{color:var(--green)}
button:focus-visible{outline:3px solid #17a681}
button:disabled{cursor:default;opacity:.55}
canvas,svg{display:block;pointer-events:none}
canvas{aspect-ratio:1;flex-shrink:0}
.launch{position:fixed;right:var(--right);bottom:var(--bottom);z-index:var(--z);width:66px;height:66px;border-radius:50%;display:grid;place-content:center;justify-items:center;background:radial-gradient(circle at 38% 20%,white,#ecfff8 75%);box-shadow:0 7px 24px #023e2c29,0 2px 7px #12372910,inset 0 0 0 1px #9ae4c9;transition:box-shadow .2s,transform .2s}
.launch canvas{width:62px;height:62px}
.launch .name,.launch .down{display:none}
.launch:after{content:"Pregúntale a Issa";background:#11483d;color:#fff;font:600 13px var(--inter);padding:10px 14px;position:absolute;right:calc(100% + 11px);top:50%;transform:translate(7px,-50%);white-space:nowrap;border-radius:12px;opacity:0;pointer-events:none;transition:.2s}
@media(min-width:768px){
.launch[aria-expanded=true]{background:var(--green);color:white;box-shadow:0 5px 20px #043d3025}
.launch[aria-expanded=true] canvas{display:none}
.launch[aria-expanded=true] .down{display:block}
.launch[aria-expanded=false]:is(:hover,:focus-visible){transform:translateY(-3px);box-shadow:0 11px 28px #06342435,inset 0 0 0 1px #6fdcb2}
.launch[aria-expanded=false]:is(:hover,:focus-visible):after{opacity:1;transform:translate(0,-50%)}
}
dialog{position:fixed;inset:auto var(--right) calc(var(--bottom) + 78px) auto;border-radius:26px;background:white;box-shadow:0 12px 68px #092e2529,0 3px 10px #19382a0c;width:min(400px,96vw);height:min(606px,calc(100dvh - var(--bottom) - 96px));max-width:none;max-height:none;margin:0;color:var(--ink);border:1px solid var(--border);padding:0;overflow:hidden;outline:none;z-index:calc(var(--z) + 1)}
dialog[open]{display:flex;flex-direction:column;animation:show .25s cubic-bezier(.15,.86,.32,1) both;transform-origin:90% 100%}
dialog::backdrop{background:#082e264a}
@keyframes show{from{opacity:0;transform:translateY(12px) scale(.966)}to{opacity:1;transform:none}}
@keyframes slide{from{transform:translateY(100%)}to{transform:none}}
.head{padding:12px 15px 8px 20px;display:flex;align-items:center;gap:8px;flex:none}
.head h2{font:700 17px/1.2 var(--sora);letter-spacing:-.052em;margin:0}
.head small{color:#376958;font:500 12px var(--inter)}
.head strong{color:var(--green)}
.spacer{flex:1}
.control{border-radius:50%;display:grid;place-items:center;width:38px;height:38px;color:#36584e}
.control:hover{background:var(--pale)}
.head .clear{font-size:12px;line-height:1.2;display:flex;align-items:center;gap:6px;padding:10px;border-radius:12px}
.head .clear:hover{background:var(--pale)}
.scroller{flex:1;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;min-height:0;padding:0 20px 12px}
dialog:not(.chat){background:radial-gradient(ellipse 85% 38% at 50% 5%,#d4f7e9,transparent),white}
.welcome{text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100%}
.welcome canvas{width:135px;height:135px}
.welcome h3{margin:8px 0 6px;letter-spacing:-.055em;font:700 24px/1.2 var(--sora)}
.welcome p{color:#4d665e;font-weight:400;font-size:14px;margin:0 0 22px}
.choices{width:100%;display:grid;gap:8px}
.option{display:flex;align-items:center;gap:10px;min-height:54px;border-radius:15px;border:1px solid var(--border);padding:9px 13px 9px 10px;font-weight:500;text-align:left;background:#ffffffcf;line-height:1.35}
.option:hover{border-color:#78c5a7;background:#f6fcf9}
.option>svg,.act>svg{flex:none;color:var(--green);margin-left:auto}
.ic{flex:none;width:34px;height:34px;border-radius:11px;background:var(--pale);color:var(--green);display:grid;place-items:center}
.bottom{background:#fff;flex:none;padding:7px 20px 14px}
form{display:flex;gap:4px;align-items:center;background:#f5f9f7;border:1px solid #c7ded4;padding:5px;border-radius:27px}
form:focus-within{border-color:var(--green);box-shadow:0 0 0 3px #c9ecdf88}
input{flex:1;min-width:0;font:400 15px var(--inter);padding:0 0 0 12px;background:none;outline:none}
input::placeholder{color:#61796f}
.send{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--green);color:white}
.send:enabled:hover{color:white;background:#075242}
.notice{color:#5d746b;text-align:center;font:400 11px/1.4 var(--inter);margin:10px 0 0}
.chat .head{background:linear-gradient(105deg,#e3f8ef,#f6fbf8);padding:8px 12px;border-bottom:1px solid var(--border);margin-bottom:8px}
.chat .head canvas{width:74px;height:74px}
.chat .head .title{flex:1}
.state{margin-top:4px;font-size:12px;color:#375e50}
.history{overflow-wrap:anywhere;line-height:1.5;font-size:15px}
.ask{width:fit-content;max-width:90%;padding:11px 15px;border-radius:18px 18px 4px 18px;background:var(--green);color:white;margin:12px 0 18px auto;white-space:pre-wrap}
.reply{margin:6px 0 25px;font-weight:400;white-space:pre-wrap}
.reply b{display:block;color:#0b6e5b;font:700 14px var(--sora);letter-spacing:-.04em;margin-bottom:5px}
.reply.alert{background:#fff7df;border-radius:14px;padding:12px}
.reply.alert b{color:#80520d}
.act{margin-top:12px;padding:11px 14px;border-radius:12px;display:flex;align-items:center;gap:10px;font:600 14px var(--inter);background:var(--pale);color:var(--green);text-align:left}
.again{font-size:13px;color:var(--green);font-weight:600;margin:2px 0;padding:8px 0}
.wait{font-weight:500;color:#477160;padding:5px 0 15px}
@media(max-width:767px){
.launch{bottom:env(safe-area-inset-bottom,0px);left:var(--issa-nav-left,60%);right:auto;width:var(--issa-nav-width,20%);height:var(--issa-nav-height,72px);padding:0;gap:0;box-shadow:none;border-radius:12px;align-content:center;background:transparent;color:var(--green)}
.launch:after{display:none}
:host([trigger-externo]) .launch{display:none}
.launch .name{display:block;font:600 11.5px/18px var(--inter);margin-top:0}
.launch canvas{width:42px;height:42px;margin-top:-3px}
dialog{inset:auto 0 var(--keyboard,0px);width:min(100%,520px);height:min(617px,calc(var(--visible,100dvh) - 12px));margin-inline:auto;max-height:98dvh;border:none;border-radius:26px 26px 0 0;padding-bottom:env(safe-area-inset-bottom,0px)}
dialog[open]{animation:slide .29s cubic-bezier(.15,.82,.29,1) both}
.bottom{padding-bottom:10px}
input{font-size:16px}
}
@media(max-width:365px){
.scroller{padding-inline:14px}.option{font-size:13px;gap:8px}.welcome h3{font-size:21px}.welcome p{font-size:13px}.bottom{padding-inline:14px}.chat .head canvas{width:58px;height:58px}.head .clear{font-size:11px;padding:8px}
}
@media(max-height:680px){
.welcome canvas{height:98px;width:98px}.welcome p{margin-bottom:15px}.head{padding-block:6px}.chat .head canvas{width:58px;height:58px}.option{min-height:48px;padding-block:7px}
}
@media(prefers-reduced-motion:reduce){*,*:after,dialog[open]{animation:none!important;transition:none!important;transform:none!important}.launch:after{top:25%}}
</style>
<button class="launch" aria-expanded="false" aria-controls="chat" aria-haspopup="dialog" aria-label="Pregúntale a Issa">
 <canvas aria-hidden="true"></canvas><span class="name">Issa</span>
 <svg class="down" aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m5 9 7 7 7-7"/></svg>
</button>
<dialog id="chat" aria-labelledby="issa-title">
 <header class="head">
  <div class="title"><h2 id="issa-title">I<strong>ss</strong>a</h2><div class="state" role="status" hidden></div></div>
  <span class="spacer"></span>
  <button class="clear" type="button" title="Borrar esta conversación" hidden>Nueva charla</button>
  <button class="control close" type="button" aria-label="Minimizar Issa"><svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-width="1.9" fill="none"><path d="M6 6l12 12M6 18 18 6"/></svg></button>
 </header>
 <section class="scroller" aria-label="Conversación">
  <div class="welcome">
   <canvas class="hero" aria-hidden="true"></canvas><h3>¿Qué resolvemos hoy?</h3>
   <p>Soy Issa, tu asistente en Fissa.</p>
   <div class="choices"></div>
  </div>
  <div class="history" role="log" aria-relevant="additions" aria-label="Mensajes"></div>
  <div class="wait" hidden>Estoy revisando tu pregunta…</div>
  <button class="again" type="button" hidden>Ver otras preguntas</button>
 </section>
 <div class="bottom">
  <form autocomplete="off">
   <input type="text" name="question" placeholder="Pregúntale a Issa" maxlength="1000" autocomplete="off" aria-label="Escribe tu pregunta" enterkeyhint="send" required>
   <button class="send" type="submit" aria-label="Enviar pregunta"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button>
  </form>
  <div class="notice">Evita incluir datos personales de pacientes.</div>
 </div>
</dialog>
`;
  const svg=(d,n=19)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor" fill="none"><path d="'+d+'"/></svg>';
  const arrow=svg('M5 19 19 5H7m12 0v12',17);
  const icons=['M3 3v16a2 2 0 0 0 2 2h16M8 15v-4m5 4V5m5 10V8','M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2zM9 9h6m-6 5h4','M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0m6 2v6m-3-3h6'];
  const labels={idle:'Asistente de Fissa',hello:'Hola',listen:'Te leo',think:'Revisando…',success:'Listo',alert:'Revisa este dato'};
  function el(tag,cls,text=''){
    const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
  }
  class IssaAssistant extends HTMLElement {
    constructor(){
      super();this.attachShadow({mode:'open'}).append(template.content.cloneNode(true));
      this.find=s=>this.shadowRoot.querySelector(s);
      this.actions=Object.create(null);this.respond=null;
      this._questions=['¿Cuánto facturé este mes?','¿Cómo facturo una consulta?','¿Cómo pido los datos del paciente?'];
      this.launch=this.find('.launch');this.dialog=this.find('dialog');this.hero=this.find('.hero');
      this.input=this.find('input');this.feed=this.find('.history');this.scroller=this.find('.scroller');
      this.mobile=matchMedia('(max-width:767px)');this.pending=null;this.timer=0;
    }
    get suggestions(){return this._questions.slice()}
    set suggestions(q){this._questions=q.map(String).slice(0,4);this.choices()}
    choices(){
      const list=this.find('.choices');list.replaceChildren();
      this._questions.forEach((text,i)=>{
        const q=el('button','option');q.type='button';
        q.innerHTML='<span class="ic">'+svg(icons[i%3])+'</span>'+arrow;
        q.insertBefore(document.createTextNode(text),q.lastChild);q.onclick=()=>this.ask(text);
        list.append(q);
      });
    }
    connectedCallback(){
      const $=this.find;
      this.events=new AbortController();
      const on=(target,type,fn)=>target?.addEventListener(type,fn,{signal:this.events.signal});
      this.small=IssaMotion.mount($('.launch canvas'),{compact:true,shadow:false});
      this.main=IssaMotion.mount(this.hero);
      if(this.hasAttribute('demo'))$('.notice').textContent='Demo local · Usa solo datos ficticios';
      this.choices();
      on(this.launch,'click',()=>this.dialog.open?this.close():this.open());
      on(this.launch,'pointerenter',e=>{if(e.pointerType==='mouse')this.small.set('hello',true)});
      on(this.launch,'pointerleave',()=>this.small.set('idle'));
      on($('.close'),'click',()=>this.close());
      on(this.dialog,'cancel',e=>{e.preventDefault();this.close()});
      on(this.dialog,'click',e=>{
        if(e.target!==this.dialog)return;
        const r=this.dialog.getBoundingClientRect();
        if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)this.close();
      });
      on(document,'keydown',e=>{
        if(e.key==='Escape'&&this.dialog.open&&!this.mobile.matches&&!document.querySelector('dialog[open]')){e.preventDefault();this.close()}
      });
      on($('.clear'),'click',()=>{this.reset();$('.close').focus()});
      on($('.again'),'click',()=>{
        this.setChat(false);this.scroller.scrollTop=0;$('.option')?.focus({preventScroll:true});
      });
      on($('.welcome'),'focusin',()=>{if(!this.pending)this.react('listen')});
      on(this.input,'input',()=>{if(!this.pending)this.react(this.input.value?'listen':'idle')});
      on(this.input,'focus',()=>{if(!this.pending)this.react('listen')});
      on(this.input,'blur',()=>{if(!this.pending&&this._pose==='listen')this.react('idle')});
      on($('form'),'submit',e=>{e.preventDefault();this.ask(this.input.value)});
      on(this.mobile,'change',()=>{
        if(!this.dialog.open)return;
        this.dialog.close();this.showDialog();
      });
      const adjust=()=>{
        const view=window.visualViewport;
        if(!view||!this.dialog.open)return;
        this.dialog.style.setProperty('--visible',Math.floor(view.height)+'px');
        this.dialog.style.setProperty('--keyboard',Math.max(0,innerHeight-view.offsetTop-view.height)+'px');
      };
      this.adjust=adjust;on(window.visualViewport,'resize',adjust);on(window.visualViewport,'scroll',adjust);
      this.react('idle');
    }
    disconnectedCallback(){
      this.events?.abort();this.small?.destroy();this.main?.destroy();
      this.pending?.abort();this.pending=null;clearTimeout(this.timer);
      if(this.dialog.open)this.dialog.close();this.reset();this.expanded(false);
    }
    showDialog(){
      if(this.mobile.matches)this.dialog.showModal();else this.dialog.show();
      this.adjust();this.find('.close').focus({preventScroll:true});
    }
    get opener(){return this.mobile.matches&&this.trigger?.isConnected?this.trigger:this.launch}
    expanded(yes){
      this.launch.setAttribute('aria-expanded',String(yes));this.launch.setAttribute('aria-label',yes?'Minimizar Issa':'Pregúntale a Issa');
      this.trigger?.setAttribute('aria-expanded',String(yes));
    }
    open(){
      if(this.dialog.open||!this.isConnected)return;
      this.expanded(true);
      this.showDialog();this.small.pause(true);
      if(this.pending)this.react('think');
      else if(!this.feed.children.length)this.react('hello',1650);
      else this.react(this._pose==='alert'?'alert':'idle');
    }
    close(){
      if(!this.dialog.open)return;
      this.dialog.close();this.expanded(false);
      this.small.set('idle');this.small.pause(false);this.opener.focus({preventScroll:true});
    }
    react(name,ms=0){
      clearTimeout(this.timer);this._pose=name;
      this.main?.set(name,true);this.find('.state').textContent=labels[name];
      if(ms)this.timer=setTimeout(()=>this.react('idle'),ms);
    }
    setChat(yes){
      const $=this.find;
      this.dialog.classList.toggle('chat',yes);
      if(yes)$('.head').prepend(this.hero);else $('.welcome').prepend(this.hero);
      $('.welcome').hidden=yes;$('.state').hidden=!yes;
      $('.clear').hidden=!this.feed.children.length&&!yes;
      $('.again').hidden=!yes||!!this.pending;
    }
    busy(yes){
      this.find('.wait').hidden=!yes;this.find('.send').disabled=yes;
      this.find('.again').hidden=yes||!this.dialog.classList.contains('chat');
      this.input.readOnly=yes;
      this.feed.querySelectorAll('button').forEach(b=>b.disabled=yes);
    }
    reset(){
      this.pending?.abort();this.pending=null;
      this.feed.replaceChildren();this.input.value='';this.busy(false);this.setChat(false);
      this.react('idle');this.scroller.scrollTop=0;
    }
    async ask(value){
      const q=String(value).trim().slice(0,1000);
      if(!q||this.pending||!this.isConnected)return;
      if(!this.dialog.open)this.open();
      const req=new AbortController();this.pending=req;
      this.input.blur();this.input.value='';this.setChat(true);this.busy(true);
      this.feed.append(el('div','ask',q));this.react('think');
      this.scroller.scrollTop=this.scroller.scrollHeight;
      let result;
      try {
        result=await this.respond(q,{signal:req.signal});
        if(!result||typeof result.text!=='string'||!result.text.trim())throw new Error('Respuesta vacía');
      } catch {
        result={text:'No pude obtener la respuesta. Intenta de nuevo en un momento.',status:'alert'};
      }
      if(req.signal.aborted||this.pending!==req||!this.isConnected)return;
      this.pending=null;this.busy(false);
      const status=['success','alert'].includes(result.status)?result.status:'idle';
      const entry=el('div','reply '+status);
      entry.append(el('b','',status==='alert'?'Issa · Atención':'Issa'),document.createTextNode(result.text));
      // El servidor solo elige una clave. Etiquetas y callbacks pertenecen al anfitrión.
      const key=result.action;
      if(typeof key==='string'&&Object.hasOwn(this.actions,key)){
        const route=this.actions[key];
        const button=el('button','act',route.label);button.insertAdjacentHTML('beforeend',arrow);
        button.onclick=()=>{this.close();route.run()};entry.append(button);
      }
      this.feed.append(entry);this.react(status,status==='success'?1750:0);
      this.scroller.scrollTop=Math.min(this.scroller.scrollHeight,entry.offsetTop-this.scroller.offsetTop-10);
    }
  }
  customElements.define('fissa-issa',IssaAssistant);
})();

export {};
