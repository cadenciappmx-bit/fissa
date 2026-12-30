/* Issa · Fissa. Animación procedural sin imágenes, librerías ni red. (Del kit Issa 1.0; en Fissa se importa
   como módulo desde src/components/issa/issa.tsx y deja window.IssaMotion.)
   Los tiempos se expresan en segundos. La superficie y el rostro se dibujan por separado. */
(function (root) {
  "use strict";
  const tau = 2*Math.PI, {sin, cos, pow, max, min} = Math;
  const clamp = n => max(0,min(n,1));
  const E = n => {n=clamp(n); return n*n*n*(10+n*(-15+6*n));};
  const O = n => 1-pow(1-clamp(n),4);
  const beat = (s,a,b,c) => E((s-a)/(b-a)) - E((s-b)/(c-b));
  const states = ['idle','hello','listen','think','success','alert'];

  // Poses continuas. Un único reloj para que la respiración no se reinicie al cambiar de estado.
  function pose(t,state,s,still=false) {
    if(still){t=0;s=state==='success'?.52:state==='hello'?.4:1.3;}
    const rest=still?0:1, wave=sin(tau*t/3.65)*rest, side=sin(tau*t/5.8)*rest;
    const hello=state==='hello'?beat(s,0,.4,1.55):0;
    const listen=state==='listen'?1:0, think=state==='think'?1:0, alert=state==='alert'?1:0;
    const yay=state==='success'?beat(s,.03,.41,1.48):0;
    const hop=state==='success'? -13*beat(s,0,.13,.26) + 92*beat(s,.11,.45,1.03) - 12*beat(s,.72,1.02,1.37):0;
    const nod=state==='hello'? 30*beat(s,.16,.49,.84)-11*beat(s,.64,.84,1.21):0;
    const pulse=sin(tau*s/1.75)*rest;
    const turn=sin(tau*t/4.5)*rest;
    const phase=t%13.9;
    let blink=0;
    if(!still){
      for(const at of [1.36,4.82,5.15,9.31,12.73]) blink=max(blink,beat(phase,at,at+.083,at+.235));
      if(state==='hello') blink=max(blink,beat(s,.36,.45,.61));
    }
    return {
      x:10*side+22*listen-20*think, y:27*wave-hop-47*hello+nod+10*listen-9*think*pulse,
      roll:.052*side+.24*hello+.283*listen-.158*think+.22*alert+.1*yay,
      yaw:.077*turn+.15*listen-.11*think+.055*hello,
      pitch:.032*wave+.13*listen-.235*think+.11*alert+.17*yay+nod/183,
      flex:15*turn+hop*.28+nod+18*listen+22*think*pulse,
      gazeX:11*side+24*listen+64*think+12*pulse*think-8*alert,
      gazeY:5*wave+32*listen-56*think+14*alert-12*yay,
      blink, happy:yay, hello, listen, think, alert, hop, pulse,
      glint:(state==='success'?beat(s,0,.42,1.58):0)+.5*hello,
      shine:sin(tau*t/4.8)*rest, accent:alert*(still?1:O(s/.32))
    };
  }
  function mix(a,b,u) {
    if(!a||u>=1)return b;
    const k=E(u),o={};
    for(const n in b)o[n]=a[n]+(b[n]-a[n])*k;
    return o;
  }
  function render(ctx,n,t,p,options={}) {
    const g=ctx;
    g.save();g.clearRect(0,0,n,n);g.scale(n/1254,n/1254);
    const gradient=(x,y,x2,y2,stops)=>{
      const c=g.createLinearGradient(x,y,x2,y2);
      for(const [r,k] of stops)c.addColorStop(r,k);
      return c;
    };
    const path=(d,fill,stroke,width=1)=>{
      const l=new Path2D(d);
      if(fill){g.fillStyle=fill;g.fill(l)}
      if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.stroke(l)}
      return l;
    };
    function ellipse(x,y,w,h,c,r=0) {
      g.beginPath();g.ellipse(x,y,w,h,r,0,tau);g.fillStyle=c;g.fill();
    }
    // Focos elípticos en coordenadas locales de cada superficie.
    function soft(x,y,w,h,c,r=0,mid=.44) {
      g.save();g.translate(x,y);g.rotate(r);g.scale(w,h);
      const f=g.createRadialGradient(0,0,0,0,0,1);
      f.addColorStop(0,c);f.addColorStop(mid,c.slice(0,7)+Math.round(parseInt(c.slice(7),16)*.56).toString(16).padStart(2,'0'));
      f.addColorStop(1,c.slice(0,7)+'00');
      g.fillStyle=f;g.fillRect(-1,-1,2,2);g.restore();
    }
    const spec=(x,y,a,b,k,r)=>soft(x,y,a,b,'#ffffff'+k,r);
    if(options.shadow!==false) {
      const scale=1+p.y/450;
      soft(623,1192,294*scale,34*scale,'#09554128');
      soft(623,1192,175*scale,21*scale,'#09554125');
    }
    g.save();
    const z=options.compact?1.015:options.shadow===false?1:.962;
    g.translate(627+p.x,630+p.y-(options.shadow===false?0:14));g.scale(z,z);
    g.rotate(p.roll);g.translate(-627,-630);
    const k=p.flex, a=p.shine, u=320*p.yaw, v=100*p.pitch;
    // Lóbulo inferior. El borde se eleva con inercia al inclinar la cabeza.
    const skirt='M246 985 C118 843 238 639 538 712 C706 760 824 888 974 '+(679+k)+' C1064 '+(563+k)+' 1186 '+(692+k)+' 1116 '+(865+k*.43)+' C1028 1107 700 1195 470 1130 Q329 1092 246 985Z';
    g.save();g.clip(path(skirt,gradient(312,753,1019,1101,[[0,'#004c2f'],[.33,'#00603b'],[.62,'#087558'],[.86,'#00895a'],[1,'#12dfa2']])));
    soft(412,801,353,273,'#002217e5',-.35);
    soft(520,888,280,129,'#015838b9',-.22);
    soft(724+u,867,430,125,'#83f4d75c',-.27);
    soft(770+u,883,278,37,'#85fbe635',-.31);
    soft(740,1090,391,76,'#002f1e60',-.18);
    soft(385,966,113,45,'#00f48488',.73);
    soft(1061,815+k*.8,123,33,'#09ffaece',-1.05);
    soft(1020,969,311,77,'#01ffbc9c',-.87);
    soft(1116,788+k*.6,165,25,'#013e2bcb',-1.36);
    path('M318 942 C438 1129 788 1196 1061 942 C905 1199 473 1170 318 942Z','#00432d68');
    path('M350 944 C489 1164 861 1177 1069 937 C869 1197 499 1164 350 944Z','#1dd7a945');
    spec(970+27*a,1012-24*a,133,11,'d5',-.66);
    spec(971+27*a,1011-24*a,70,4,'dc',-.66);
    spec(772+48*a,1127-9*a,123,9,'67',-.2);
    path(skirt,null,'#91ffdc90',9);
    path(skirt,null,'#cdfdeecc',2.8);
    const rim='M532 730 C750 803 857 870 979 '+(674+k)+' C1036 '+(590+k)+' 1129 '+(691+k)+' 992 '+(775+k*.85)+' C856 882 633 823 532 742Z';
    path(rim,gradient(840,742+k,884,853+k,[[0,'#52e2a4'],[.39,'#acffdb'],[.63,'#52e7b1'],[.91,'#009665']]),'#8efedca6',5);
    soft(770,797,147,27,'#f5fffafa',.09);
    spec(1035,644+k,39,8,'da',-.23);
    g.restore();

    // La lámina de la cara vuelve bajo el pliegue. Sus bordes y reflejos siguen la mirada.
    const lid='M268 1009 C20 769 88 '+(454+v)+' 375 '+(248+v)+' C593 '+(90+v)+' 818 '+(129+v)+' '+(939+u*.24)+' '+(266+v)+' C1100 '+(456+v)+' 975 '+(712+v)+' 652 757 C513 777 373 787 301 864 Q231 933 268 1009Z';
    const skin='M261 1003 C12 739 119 '+(427+v)+' 383 '+(239+v)+' C586 '+(96+v)+' 805 '+(120+v)+' '+(936+u*.25)+' '+(266+v)+' C1103 '+(459+v)+' 976 '+(725+v)+' 635 758 C478 772 321 789 259 893 Q218 957 261 1003Z';
    path('M196 907 C176 740 321 640 657 714 L624 768 Q247 825 278 1012 Q213 963 196 907Z','#108653');
    path(lid,gradient(211,807,261,922,[[0,'#a4f8d0'],[.55,'#87e3aa'],[.96,'#2e9f65']]));
    path('M211 947 C190 798 466 746 664 753 C549 783 390 772 303 880 C250 936 260 982 298 1039 Q232 988 211 947Z',gradient(317,824,348,897,[[0,'#b8ffe1'],[.58,'#54d993'],[1,'#117f48']]),'#93f6ae95',2);
    g.save();
    g.clip(path(skin,gradient(355,248,729,813,[[0,'#aff6d7'],[.37,'#a7f7de'],[.64,'#8ce4bf'],[.86,'#59cfa2'],[1,'#92ffcd']])));
    soft(531+u,458+v,515,299,'#d3fff3ba',-.36);
    soft(746+u,424+v,257,234,'#64d29353',-.4);
    soft(280,598,340,94,'#92f7b5b1',-1.08);
    soft(618,662,315,74,'#77e0b061',-.33);
    soft(192,659,334,57,'#20a86c48',-1.38);
    soft(865,326,205,103,'#b9ffda72',.74);
    soft(387+u,291+v+13*a,234,57,'#feffffeb',-.583);
    spec(357+u*.6,281+v+11*a,144,17,'e4',-.62);
    spec(483+u,391+v,192,80,'68',-.53);
    spec(625+u,172+v,112,14,'7f',-.05);
    path(skin,null,'#b5ffdc3c',71);path(skin,null,'#c5ffdf4e',38);
    path(skin,null,'#d4fff3a9',14);path(skin,null,'#f9ffffe6',4);
    spec(437+27*a,785,222,19,'c0',-.18);spec(580+37*a,760,98,6,'f6',-.085);
    g.restore();
    // Proyección ortogonal de rasgos sobre un casquete. Las pupilas y los brillos tienen profundidades distintas.
    const project=(x,y,z)=>{
      const zz=z*cos(p.yaw)-x*sin(p.yaw);
      return [x*cos(p.yaw)+z*sin(p.yaw),y*cos(p.pitch)+zz*sin(p.pitch)];
    };
    g.save();g.translate(615,457);g.rotate(-.17);
    function eye(sign) {
      const [x,y]=project(sign*153+p.gazeX*.72,p.gazeY*.62,220);
      const open=(1-p.blink)*(1-p.happy);
      const w=(37+3*p.listen+5*p.alert-5*p.think)*(1-sign*p.yaw*.29),h=(78+7*p.listen+4*p.alert-7*p.think);
      g.save();g.translate(x,y);g.rotate(-sign*.018);
      soft(4,29,91,137*open+23,'#0c864837');
      if(open<.19||p.happy>.5) {
        const high=13+29*p.happy;
        path('M-46 11 Q0 '+(10-2*high)+' 46 11',null,'#003d2c',17+6*p.happy);
      } else {
        g.scale(1,open);
        g.beginPath();g.roundRect(-w,-h,w*2,h*2,w);
        g.fillStyle=gradient(-w,0,w,0,[[0,'#147258'],[.12,'#014d39'],[.52,'#003424'],[.84,'#003121'],[1,'#166b4b']]);
        g.fill();g.lineWidth=2;g.strokeStyle='#d8fff6ce';g.stroke();g.clip();
        soft(11,48,54,52,'#001e15ae');
        spec(-14-14*p.yaw,-51-8*p.pitch,18,12,'a4',-.89);
        ellipse(-13-21*p.yaw,-50-16*p.pitch,8.3,13.2,'#f5fffc',.56);
        ellipse(-16-20*p.yaw,-52-13*p.pitch,4.5,7.5,'white',.52);
        soft(0,h,39,16,'#59e2a86a');
      }
      g.restore();
    }
    eye(-1);eye(1);
    const [mx,my]=project(p.gazeX*.31,99+p.gazeY*.43,242);
    g.translate(mx,my);
    const wide=60+11*p.happy+4*p.hello-24*p.think-35*p.alert;
    const curve=19+18*p.happy-8*p.listen-21*p.think-22*p.alert;
    const gap=17+30*p.happy+6*p.hello;
    const smile='M-'+wide+' 6 Q-'+(wide+9)+' -9 -'+(wide-8)+' -3 Q0 '+(curve*2)+' '+(wide-6)+' -4 Q'+(wide+10)+' -11 '+wide+' 7 C'+(.52*wide)+' '+(curve*1.35+gap)+' '+(-.56*wide)+' '+(curve*1.35+gap)+' -'+wide+' 6Z';
    if(p.alert<=.6)path(smile,gradient(0,-2,0,curve+gap,[[0,'#006047'],[.55,'#003628'],[1,'#002b1d']]),'#00432fff',3);
    if(p.alert>.6)ellipse(0,12,18,23*p.alert,'#003726');
    if(p.happy>.44)ellipse(1,55,24*p.happy,7*p.happy,'#54d59d');
    g.restore();g.restore();

    const shine=(x,y,r)=>{
      if(r<=1)return;
      g.save();g.translate(x,y);g.scale(r,r);
      path('M0 -1.28 C.13 -.28 .22 -.17 1 0 C.22 .17 .13 .28 0 1.28 C-.13 .28 -.22 .17 -1 0 C-.22 -.17 -.13 -.28 0 -1.28Z',gradient(0,-1,0,1,[[0,'#57e6ad'],[1,'#007753']]));
      g.restore();
    };
    if(p.glint>0){
      shine(1057+35*p.glint,335-59*p.glint,88*p.glint);
      shine(987,144,45*p.glint);shine(128,446-36*p.glint,55*p.glint);
    }
    if(p.think){
      for(let i=0;i<3;i++){
        const amp=options.still?.45:.5-.5*cos(5*t-i*1.1);
        ellipse(897+111*i,183-36*amp+10*i,(30+10*amp)*p.think,(30+10*amp)*p.think,gradient(0,105,0,222,[[0,'#14bc88'],[1,'#04604d']]));
      }
    }
    if(p.accent>0){
      g.save();g.translate(1085,244);g.scale(p.accent,p.accent);
      ellipse(0,0,120,120,'#fffdf5');
      ellipse(0,0,106,106,gradient(0,-90,0,100,[[0,'#ffd675'],[1,'#f2ae30']]));
      path('M0 -49V12',null,'#5d3c00',26);ellipse(0,51,14,14,'#5d3c00');g.restore();
    }
    g.restore();
  }

  // Reloj bajo demanda. Detiene los fotogramas al ocultar la página o salir del área visible.
  function mount(canvas,options={}) {
    const ctx=canvas.getContext('2d'),mq=matchMedia('(prefers-reduced-motion: reduce)');
    let raf=0, visible=true, destroyed=false, paused=false, prevTime=0, t=0, start=0;
    let state='idle', before=null, last=null, lastPaint=-1;
    function size() {
      const w=canvas.getBoundingClientRect().width;
      const px=Math.max(1,Math.min(1400,Math.round(w*Math.min(3,devicePixelRatio||1))));
      if(canvas.width!==px||canvas.height!==px)canvas.width=canvas.height=px;
    }
    function draw() {
      if(canvas.width<2)return;
      last=mix(before,pose(t,state,t-start,mq.matches),mq.matches?1:(t-start)/.21);
      render(ctx,canvas.width,t,last,{...options,still:mq.matches});
    }
    function step(ms) {
      if(prevTime)t+=Math.min(.08,(ms-prevTime)/1000);
      prevTime=ms;
      const fps=state==='idle'&&options.compact?24:60;
      if(t-lastPaint>=1/fps-.001){draw();lastPaint=t}
      raf=requestAnimationFrame(step);
    }
    function sync() {
      cancelAnimationFrame(raf);prevTime=0;
      if(destroyed||!visible||document.hidden)return;
      size();draw();if(!paused&&!mq.matches)raf=requestAnimationFrame(step);
    }
    const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync()});
    const ro=new ResizeObserver(sync);
    io.observe(canvas);ro.observe(canvas);mq.addEventListener('change',sync);
    document.addEventListener('visibilitychange',sync);sync();
    return {
      set(next,replay=false) {
        if(!states.includes(next))throw new RangeError('Estado de Issa desconocido');
        if(state===next&&!replay)return;
        before=last;state=next;start=t;if(!destroyed)sync();
      },
      pause(stop=true){paused=stop;sync()},
      destroy(){destroyed=true;cancelAnimationFrame(raf);io.disconnect();ro.disconnect();
        document.removeEventListener('visibilitychange',sync);mq.removeEventListener('change',sync)}
    };
  }
  root.IssaMotion=Object.freeze({mount,render,pose,mix,states:Object.freeze(states)});
})(typeof window==='undefined'?globalThis:window);

export {};
