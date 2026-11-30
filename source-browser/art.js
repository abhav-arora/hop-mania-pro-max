/* Painted crossing, drawn in logical pixels. World coordinates use one tile per lane. */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const animals = [
    {id:'chick',name:'Chicken',colour:'#ffdc82'},
    {id:'fox',name:'Fox',colour:'#ff9b68'},
    {id:'frog',name:'Frog',colour:'#9edc82'},
    {id:'rabbit',name:'Rabbit',colour:'#e4c5f3'},
    {id:'raccoon',name:'Raccoon',colour:'#acc9d8'},
    {id:'penguin',name:'Penguin',colour:'#9ecedb'}
  ];
  const terrain = [
    {name:'Meadow',land:['#a4cf71','#add779'],shade:'#87b660',trees:['#519c67','#67af6c','#8ac46d'],road:'#536771',water:'#4fabba',lip:'#bde298',flower:'#fff1b6'},
    {name:'Dusty Canyon',land:['#e5bc83','#efc991'],shade:'#d4a66b',trees:['#518963','#64a777','#87b487'],road:'#766b68',water:'#5aabae',lip:'#f4d49e',flower:'#f97b67'},
    {name:'Frost Fields',land:['#d7e8e8','#e5f0ec'],shade:'#b6d5dc',trees:['#4c7e87','#77a5a3','#e9f4e9'],road:'#637784',water:'#65a8c4',lip:'#f2fff3',flower:'#9bc1c3'},
    {name:'Midnight City',land:['#536278','#5b6c80'],shade:'#48546c',trees:['#3f6e74','#549191','#79aa9d'],road:'#374458',water:'#387c98',lip:'#778695',flower:'#f8c970'}
  ];
  const states = new WeakMap();
  const litCache = new Map();
  const style = index => terrain[Math.floor(Math.max(0,index)/25)%terrain.length];
  const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
  const positive = (n,size) => ((n%size)+size)%size;
  function tint(hex,factor) {
    const key = hex + factor;
    if (!litCache.has(key)) {
      const value = parseInt(hex.slice(1),16);
      const channels = [value>>16,(value>>8)&255,value&255].map(n=>Math.min(255,Math.round(n*factor)));
      litCache.set(key,'rgb('+channels.join(',')+')');
    }
    return litCache.get(key);
  }
  function face(c,points,color) {
    c.fillStyle=color; c.beginPath(); c.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);
    c.closePath(); c.fill();
  }
  function stroke(c,points,color,width=1) {
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    c.stroke();
  }
  function oval(c,x,y,rx,ry,col,angle=0) {
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,Math.max(.05,rx),Math.max(.05,ry),angle,0,TAU);c.fill();
  }
  function ring(c,x,y,rx,ry,col,width=1,angle=0) {
    c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);c.stroke();
  }
  // Ground axes: right goes down the screen a little; forward goes up and right.
  function local(x,y,h=0){return [x+y*.40,x*.16-y*.68-h];}
  function block(c,x,y,w,d,z,h,color) {
    const u=x-w/2,v=y-d/2;
    const a=local(u,v,z+h),b=local(u+w,v,z+h),e=local(u+w,v+d,z+h),f=local(u,v+d,z+h);
    face(c,[a,b,local(u+w,v,z),local(u,v,z)],tint(color,.82));
    face(c,[b,e,local(u+w,v+d,z),local(u+w,v,z)],tint(color,.69));
    face(c,[a,b,e,f],color);
  }
  function star(c,x,y,r,color) {
    const vertices=[];
    for(let i=0;i<8;i++){const a=i*Math.PI/4,rad=i%2?r*.30:r;vertices.push([x+Math.cos(a)*rad,y+Math.sin(a)*rad]);}
    face(c,vertices,color);
  }
  // Rotate the animal on the ground plane before projecting it. Feet, ears and
  // markings share the same pivot, while wheels, lanes and shadows stay put.
  function animalGeometry(c, yaw) {
    if (!yaw) return {part: block, project: local, finish() {}};
    const cosine = Math.cos(yaw), sine = Math.sin(yaw);
    const project = (x,y,z) => local(x*cosine+y*sine, y*cosine-x*sine, z);
    const nearX = .4*cosine+sine, nearY = .4*sine-cosine;
    const queue = [];
    function part(context,x,y,w,d,z,h,color) {
      queue.push({x,y,w,d,z,h,color,transform:context.getTransform(),
        depth:nearX*x+nearY*y+.744*(z+h*.5)});
    }
    function finish() {
      // Paint surfaces on the near side of a box after their supporting box,
      // even when the middle of a tiny decal sits lower than the box centre.
      queue.sort((a,b) => {
        const separation = [];
        for (const [centre,extent,near] of [['x','w',nearX],['y','d',nearY]]) {
          const distance = a[centre]-b[centre];
          if (Math.abs(near)>.001 && Math.abs(distance)+.001 >= (a[extent]+b[extent])*.5)
            separation.push(Math.sign(distance*near));
        }
        if(a.z>=b.z+b.h-.001)separation.push(1);
        else if(b.z>=a.z+a.h-.001)separation.push(-1);
        if(separation.length && separation.every(value=>value===separation[0]))return separation[0];
        return a.depth-b.depth;
      });
      c.save();
      for(const box of queue) {
        const {x,y,w,d,z,h,color}=box;
        const left=x-w/2, right=x+w/2, back=y-d/2, front=y+d/2, top=z+h;
        const sideX=nearX>0?right:left, sideY=nearY>0?front:back;
        const lightX=.76-.07*(nearX>0?1:-1)*cosine;
        const lightY=.76-.07*(nearY>0?1:-1)*sine+.06*(nearY>0?1:-1)*-cosine;
        c.setTransform(box.transform);
        face(c,[project(left,sideY,z),project(right,sideY,z),project(right,sideY,top),project(left,sideY,top)],tint(color,Math.round(lightY*20)/20));
        face(c,[project(sideX,back,z),project(sideX,front,z),project(sideX,front,top),project(sideX,back,top)],tint(color,Math.round(lightX*20)/20));
        face(c,[project(left,back,top),project(right,back,top),project(right,front,top),project(left,front,top)],color);
      }
      c.restore();
    }
    return {part,project,finish};
  }
  function animalFace(c,id,part,clock) {
    const plate=(x,y,z,w,h,color)=>part(c,x,y,w,.72,z,h,color);
    const ivory='#fff4dd', ink='#2d3542';
    function eyes(y,z,spacing,size) {
      const blink=positive(clock+spacing*.7,4.1)>4.00;
      for(const side of [-1,1]){
        const x=side*spacing;
        plate(x,y,z+(blink?size*.36:0),size,blink?1.3:size*1.15,ink);
        if(!blink)plate(x-.55,y+.8,z+size*.60,size*.40,size*.40,'#fff9e5');
      }
    }
    if(id==='fox'||id==='raccoon'){
      const raccoon=id==='raccoon';
      for(const side of [-1,1]){
        plate(side*8.5,14.7,39.5,4,4.5,raccoon?'#d2beaf':'#f0bea0');
        plate(side*9,22.6,20.7,7,5.8,ivory);
        plate(side*6.5,23.0,22,8,4,ivory);
        if(raccoon)plate(side*7.0,22.7,27.6,10,7.0,'#3d4854');
      }
      eyes(23.6,29,7.4,4.1);
      part(c,0,25.5,10,7,22.5,5.5,raccoon?'#eee2cb':'#fff1d2');
      part(c,0,29.1,6.1,2.4,26.7,3.4,ink);
    }else if(id==='frog'){
      for(const side of [-1,1])plate(side*11,19.6,27.2,8.6,7.1,'#f9f0b3');
      eyes(20.5,28.5,11,4.5);
      plate(0,19.6,19,16,1.65,'#547a55');
      for(const side of [-1,1]){
        plate(side*8.5,19.7,20,2,2.2,'#547a55');
        plate(side*12.8,19.7,22,4,2.5,'#efb394');
      }
    }else if(id==='rabbit'){
      eyes(19.2,29.5,6.5,3.8);
      for(const side of [-1,1]){
        plate(side*4.2,19.3,23.7,7.2,4.1,'#fff3ec');
        plate(side*9.1,19.4,26.8,3.2,1.8,'#e5afba');
      }
      plate(0,20.2,26.2,4.1,2.7,'#cb8995');
      plate(.2,19.95,21.8,2.8,2.4,ivory);
    }else if(id==='penguin'){
      plate(0,11.3,6,16,17,'#fff2d4');
      for(const side of [-1,1])plate(side*5.6,20.0,26.5,9.7,10.3,'#fff0d2');
      eyes(20.9,30.3,5.9,3.6);
      part(c,0,22.9,9.4,6.0,26.9,4.0,'#ffbc62');
    }else{
      eyes(19.7,30.3,6.4,3.8);
      for(const side of [-1,1])plate(side*7.8,19.8,27.7,3.1,2.0,'#efa78b');
      part(c,1.2,19.4,4.9,3.0,21.9,5.4,'#ea725d');
      part(c,0,23.4,8.7,5.8,26.8,4.3,'#ffc361');
    }
  }
  function drawAnimal(c,id,pose) {
    const {jump,clock,swim,land}=pose;
    const {phase=0,stride=1,motion=1}=pose;
    const wiggle=Math.sin(clock*(swim?12:4));
    const bodyBob=(swim?wiggle*1.6:Math.sin(clock*3)*.75)*motion*(1-land);
    const kick=Math.sin(Math.PI*Math.min(1,phase/.65))*motion;
    const sway=Math.sin(clock*3.2)*1.5*motion;
    const yaw=pose.yaw||0;
    const model=animalGeometry(c,yaw);
    const block=model.part;
    c.save();
    c.translate(0,bodyBob);
    const squash=land*(id==='frog'?.30:.20);
    c.scale(1+squash-jump*.05,1-squash+jump*.08);
    if(id==='penguin')c.rotate(stride*(jump*.22-land*.09));
    function pivot(x,y,z,angle,draw){
      const [px,py]=model.project(x,y,z);
      c.save();c.translate(px,py);c.rotate(angle*Math.cos(yaw));c.translate(-px,-py);draw();c.restore();
    }
    // The trailing feet rotate with the body when the animal turns around.
    const legs=(color,spread=9,size=7)=>{
      for(const side of [-1,1]){
        const alternating=id==='raccoon'||id==='penguin'||id==='chick';
        const extend=swim?5*Math.sin(clock*12+side)*motion:jump*(alternating?6+side*stride*10:7);
        block(c,side*(spread+jump*2),-4-extend,size,9+Math.max(0,extend),0,4,color);
      }
    };
    const flap=(side,color)=>{
      const v=-5-jump*3;
      const wingBeat=id==='chick'?jump*(.85+.44*Math.sin(phase*TAU*2)):jump*(.78+.24*stride*side);
      pivot(side*13,-2,22,-side*wingBeat,()=>{
        block(c,side*14,v,6,15,8,15,color);
      });
    };
    if(id==='fox'||id==='raccoon'){
      const fox=id==='fox',main=fox?'#e68143':'#91a0aa',dark=fox?'#744f42':'#4b5869';
      legs(dark);
      block(c,0,-1,26,31,5,18,main);
      // Narrow nose on the *far* end, pointed ears framing the back of the head.
      block(c,0,20,13,11,20,8,fox?'#f6dfb5':'#dae0dc');
      block(c,0,26,6,4,25,4,'#3d484d');
      block(c,0,12,26,20,18,21,main);
      for(const side of [-1,1]){
        block(c,side*8.5,10,8,8,37,8,main);
        block(c,side*9,10,5,6,44,4,dark);
      }
      // Tapered rear tail, with a pale tip or a raccoon's three rings.
      const lift=4+kick*6;
      const tailSweep=fox?-.62*kick+.3*land:stride*(.5*jump-.20*land);
      pivot(0,-14,14,tailSweep,()=>{
      block(c,sway,-16,12,12,9+lift,9,main);
      block(c,2+sway,-23,13,12,12+lift,9,fox?main:dark);
      block(c,3+sway,-30,11,10,15+lift,8,fox?'#f9e5c9':'#aab4b5');
      block(c,4+sway,-35,7,6,17+lift,5,fox?'#fff0d8':dark);
      });
      if(!fox)block(c,0,10,23,4,29,5,'#65717a');
    }else if(id==='frog'){
      for(const side of [-1,1]){
        const knee=12+side*stride*jump+kick*4;
        block(c,side*knee,-7-kick*6,11,15,4,9,'#78ae5a');
        block(c,side*(knee+2),-14-kick*12,6,8+kick*13,3,5,'#69a961');
        block(c,side*(knee+3),-17-kick*19,9,7,1,3,'#b1dc79');
        block(c,side*12,10+9*jump,7,8+4*jump,6,7,'#a6cd71');
      }
      block(c,0,0,30,28,6,14,'#99d86e');
      block(c,0,10,34,18,16,12,'#ace784');
      for(const side of [-1,1]){
        block(c,side*11,14,10,10,27,8,'#9fd877');
        block(c,side*11,16,6,6,34,2,'#c2ed96');
      }
      block(c,2,-5,8,7,20,1,'#70ac62');block(c,-6,-11,5,4,20,1,'#6da75c');
    }else if(id==='rabbit'){
      legs('#d2c4db',9,9);
      block(c,0,-2,25,25,4,22,'#e0d2e7');
      block(c,0,9,22,19,22,17,'#eee2ef');
      for(const side of [-1,1]){
        const earHeight=19+(side<0?1:-1);
        // Each ear hinges at its base. The tips lag on ascent and rebound on contact.
        const bend=(-.95*kick+.42*land)*(side<0?.78:1)+side*jump*.10;
        pivot(side*6,9,37,bend,()=>{
        block(c,side*6,9,6,7,37,earHeight,'#ddcfe5');
        block(c,side*6,11,3,4,37+earHeight,3,'#f8eaf4');
        if(.4*Math.sin(yaw)>Math.cos(yaw))block(c,side*6,12.95,3.8,.74,40,earHeight-5,'#e7aebc');
        });
      }
      block(c,0,-16,10,10,12,10,'#fffaef');
    }else if(id==='penguin'){
      legs('#ecad5d',8,8);
      block(c,0,0,26,22,4,24,'#3f5569');
      flap(-1,'#2e4356');flap(1,'#41576a');
      block(c,0,10,21,19,23,19,'#364b5b');
      block(c,0,21,10,8,28,5,'#f4b35e');
      block(c,0,-14,10,8,7,6,'#2f4759');
      block(c,0,5,25,16,25,4,'#e2ad67');
      block(c,-8,-5,6,7,15,11,'#eba75a');
    }else{
      legs('#ffb44c',8,6);
      block(c,0,0,25,25,5,22,'#fff3d4');
      flap(-1,'#e8dbb8');flap(1,'#fff4db');
      block(c,0,10,20,18,23,16,'#fff5dd');
      block(c,0,22,10,9,26,5,'#ffc15d');
      block(c,0,9,5,12,38,7,'#f16c59');block(c,0,14,5,4,44,4,'#f16c59');
      block(c,-3,-15,6,9,17,12,'#eacba3');block(c,3,-16,7,9,20,14,'#fff5de');
    }
    if(.4*Math.sin(yaw)>Math.cos(yaw))animalFace(c,id,block,clock);
    model.finish();
    c.restore();
  }
  function sizeCanvas(canvas){
    const width=canvas.clientWidth||canvas.width||400,height=canvas.clientHeight||canvas.height||300;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);
    return {c,width,height};
  }
  function drawSwingWeb(view, height) {
    const {c, world, project, s, options} = view;
    const swing = world.swing;
    const anchor = project(5, swing.target + 1, 132);
    const hand = project(world.visualX, world.visualRow, height + 20);
    const elapsed = swing.t;
    const release = options.reducedMotion ? 0 : clamp((elapsed - .86) / .14, 0, 1);
    const cast = options.reducedMotion ? 1 : 1 - (1 - Math.min(1, elapsed / .13)) ** 2;
    const tip = hand.map((coord, axis) => coord + (anchor[axis] - coord) * cast);
    const wrist = hand.map((coord, axis) => coord + (anchor[axis] - coord) * release);
    const slack = options.reducedMotion ? 0 : (1 - cast) * 25 + 25 * release;
    const bendX = (wrist[0] + tip[0]) / 2 - slack * s;
    const bendY = (wrist[1] + tip[1]) / 2 + slack * s;

    c.save();
    c.globalAlpha = 1 - release;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(...wrist);
    c.quadraticCurveTo(bendX, bendY, ...tip);
    c.strokeStyle = '#32485b90';
    c.lineWidth = 3.6 * s;
    c.stroke();
    c.strokeStyle = '#fffcef';
    c.lineWidth = 1.8 * s;
    c.stroke();
    if (cast >= .99) {
      const snap = options.reducedMotion ? 0 : Math.max(0, 1 - Math.abs(elapsed - .18) / .09);
      for (let k = 0; k < 5; k++) {
        const angle = k * TAU / 5;
        const radius = (8 + snap * 7) * s;
        stroke(c, [anchor, [anchor[0] + Math.cos(angle) * radius, anchor[1] + Math.sin(angle) * radius * .75]], '#fff9dc', 1.4 * s);
      }
    }
    c.restore();
  }

  function drawCloseCall(view) {
    const {world, project, s, c, width, options} = view;
    const stamp = world.lastCloseCall;
    if (!stamp || world.dead) return;
    const age = world.time - stamp.time;
    if (age < 0 || age >= .78) return;
    const p = project(stamp.x, stamp.row, 26);
    const size = clamp(s, .72, 1.3);
    const side = p[0] < width * .64 ? 1 : -1;
    const pop = options.reducedMotion ? 1 : 1 + .14 * Math.sin(Math.PI * Math.min(1, age / .16));
    const rise = options.reducedMotion ? 0 : Math.min(1, age / .55) * 10 * size;
    const horizontal = clamp(p[0] + side * 73 * size, 47 * size, width - 47 * size);
    c.save();
    c.globalAlpha = Math.min(1, (.78 - age) / .22);
    c.translate(horizontal, p[1] - rise);
    c.scale(size * pop, size * pop);
    c.rotate(-.055);
    face(c, [[-44,-11],[39,-11],[44,-6],[44,11],[-40,11],[-44,7]], '#183638');
    stroke(c, [[-42,8],[42,8]], '#ffd778', 2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 11px "Segoe UI",sans-serif';
    c.fillStyle = '#fff4d8';
    c.fillText('CLOSE CALL!', 0, -1);
    c.restore();
  }

  function portrait(canvas,id,clock=0){
    if(!canvas||!canvas.clientWidth||!canvas.clientHeight)return;
    const {c,width,height}=sizeCanvas(canvas);
    c.clearRect(0,0,width,height);c.save();
    const s = Math.min(width / 69, height / 91);
    const beat = clock % 1.65;
    const phase = Math.min(1, beat / .44);
    const jump = Math.sin(phase * Math.PI);
    const land = beat > .44 ? Math.max(0, 1 - (beat - .44) / .15) : 0;
    const stride = Math.floor(clock / 1.65) % 2 ? -1 : 1;
    c.translate(width * .51, height * .85);
    c.scale(s, s);
    oval(c, 1, 1, 16 - jump * 3, 5 - jump, '#20362c35', .16);
    c.translate(0, -(id === 'frog' ? 14 : 10) * jump);
    drawAnimal(c, id, {jump, phase, stride, clock, swim: false, land, yaw: Math.PI});
    c.restore();
  }
  function layout(canvas,world,options) {
    const {c,width,height}=sizeCanvas(canvas);
    const zoom=Math.min(width/870,height/690);
    c.save();c.clearRect(0,0,width,height);
    const camera=world.camera,s=zoom;
    const cx=width*.50,cy=height*.71;
    const project=(x,r,h=0)=>[cx+((x-5)*64+(r-camera)*25.6)*s,cy+((x-5)*10.24-(r-camera)*43.52-h)*s];
    const drawAt=(x,r,fn)=>{
      const [sx,sy]=project(x,r);
      // A whole log may extend rightward from an origin outside the screen.
      if(sx < -360*s || sx > width+240*s || sy < -110*s || sy > height+200*s)return;
      c.save();c.translate(sx,sy);c.scale(s,s);fn(c);c.restore();
    };
    return {c,width,height,s,project,drawAt,world,clock:world.time,options};
  }
  function hash(x,r){
    let h=Math.imul(x+133,1597334677)^Math.imul(r+281,3812015801);
    h=Math.imul(h^(h>>>16),2246822507);return ((h^(h>>>13))>>>0)/4294967296;
  }
  function shadow(c,w,d,alpha=.18){oval(c,3,3,w,d,'rgba(30,49,51,'+alpha+')',.16);}
  function tree(c,r,x,b){
    const h=hash(Math.round(x),r);shadow(c,21,8);
    if(b===terrain[1]){
      block(c,0,0,12,12,0,36+h*9,b.trees[1]);
      block(c,-9,-1,12,8,14,7,b.trees[0]);block(c,-14,-1,6,7,17,13,b.trees[1]);
      block(c,9,1,9,7,21,6,b.trees[0]);block(c,13,1,6,7,25,10,b.trees[2]);
      block(c,1,1,5,5,36+h*9,4,'#ee927a');
    }else if(b===terrain[3]){
      block(c,0,0,13,12,0,7,'#8693a0');block(c,0,0,4,4,7,46,'#485d70');
      block(c,3,0,10,5,50,4,'#536779');oval(c,6,-50,8,6,'#ffde94');
      block(c,6,0,13,9,55,4,'#748493');
    }else{
      block(c,0,0,9,9,0,33,'#aa805b');
      const tall=b===terrain[2]||h>.47;
      if(tall){
        for(let j=0;j<3;j++){
          const w=35-8*j,z=17+j*13;
          block(c,0,1,w,w*.72,z,14,b.trees[j]);
          if(b===terrain[2])block(c,0,1,w*.9,w*.65,z+14,3,'#e5f3e9');
        }
      }else{
        block(c,0,0,33,26,20,25,b.trees[1]);block(c,-6,3,22,19,40,14,b.trees[2]);
        block(c,12,1,16,18,28,14,b.trees[0]);
      }
    }
  }
  function meadow(v,r,b){
    const {drawAt,c}=v;
    for(let x=-9;x<21;x++){
      if(hash(x,r)>.56)continue;
      drawAt(x+hash(x+77,r)*.6,r+.13,()=>{
        const n=hash(x,r+61);
        stroke(c,[[-4,0],[-1,1],[0,-3]],b.shade,1.4);
        if(n<.45){stroke(c,[[1,1],[4,-2]],b.shade,1.4);}
        if(n>.82){for(let i=0;i<3;i++)oval(c,i*3-3,-2-Math.abs(i-1)*1.7,1.7,1.4,b.flower);}
      });
    }
  }
  function roadside(v,r,l,b){
    const {drawAt,c,project,s}=v;
    if(l.kind==='grass'){
      meadow(v,r,b);
      if(r>=0)for(const x of l.trees)drawAt(x,r,()=>tree(c,r,x,b));
      for(const x of [-3,-1.7,11.7,13.5,16]){
        if(hash(Math.floor(x*19),r)>.45)drawAt(x,r,()=>tree(c,r,x,b));
      }
    }else if(l.kind==='road'){
      const band=l.roadBand;
      const edge=!band||band.index===band.width-1;
      const median=band&&band.index===Math.ceil(band.width/2)-1;
      const line=(at,color,weight)=>stroke(c,[project(-24,r+at),project(32,r+at)],color,weight*s);
      if(!band||band.index===0)line(-.48,'#e6e1c0',2.3);
      if(edge)line(.48,'#e6e1c0',2.3);
      else if(median){
        line(.46,'#edbd64',2);line(.54,'#edbd64',2);
      }else for(let x=-20;x<32;x+=2.25){
        stroke(c,[project(x,r+.50),project(x+.91,r+.50)],'#ecead18f',2.2*s);
      }
      if(edge||band.index===0)for(const x of [-.8,10.8])drawAt(x,r+(edge?.4:-.4),()=>{
        block(c,0,0,4,4,0,9,'#e7e5c9');block(c,0,0,4,4,7,3,'#dd9566');
      });
    }else if(l.kind==='river')riverSurface(v,l,b);
  }
  function riverSurface(v,lane,biome) {
    const {c,project,s,world}=v;
    const row=lane.row;
    const centre=5-(row-world.camera)*.4;
    const halfWidth=v.width/(128*s)+3;
    const left=centre-halfWidth, right=centre+halfWidth;
    const farBank=world.lane(row+1).kind!=='river';
    const nearBank=world.lane(Math.max(0,row-1)).kind!=='river';
    const dir=world.direction(lane);
    const drift=v.options.reducedMotion?0:world.travel(lane)*.67;

    // A reach has two shorelines. The interior stays open so its alternating
    // currents read as a single body of water, without curbs between lanes.
    const band=lane.riverBand;
    if(band && band.index>0 && band.index<band.width-1){
      face(c,[project(left,row-.51),project(right,row-.51),project(right,row+.51),project(left,row+.51)],'#185b7826');
    }
    for(const edge of [-1,1]){
      if(!(edge===1?farBank:nearBank))continue;
      const bank=row+edge*.5,shallows=bank-edge*.13;
      face(c,[project(left,bank),project(right,bank),project(right,shallows),project(left,shallows)],'#bcddba48');
      stroke(c,[project(left,bank),project(right,bank)],biome.lip,3*s);
      for(let k=Math.floor(left);k<right;k++){
        if(hash(k,row+edge)>.32)continue;
        const x=k+.35;
        stroke(c,[project(x,shallows),project(x+.10,shallows-edge*.03),project(x+.26,shallows-edge*.03)],'#e8f7dbb0',1.5*s);
      }
    }
    const step=2.35;
    const offset=positive(drift+hash(row,94)*step,step);
    for(let k=Math.floor((left-offset)/step);k*step+offset<right;k++){
      const x=k*step+offset;
      const waterRow=row+.19+(hash(k,row)-.5)*.15;
      // A broken tail and a bright downstream tip show direction even when still.
      stroke(c,[project(x-dir*.53,waterRow),project(x-dir*.39,waterRow)],'#c9f0e34d',1.3*s);
      stroke(c,[project(x-dir*.29,waterRow),project(x,waterRow)],'#d7f6ea91',1.6*s);
      if(k%2===0)stroke(c,[project(x-dir*.09,waterRow+.055),project(x,waterRow),project(x-dir*.09,waterRow-.055)],'#e0f7e7a8',1.7*s);
    }
  }
  function crackedBark(c,length,stress) {
    // Peeled bark and a dark branching split are visible before the first step.
    for(const [start,fraction] of [[.21,.19],[.57,.14]]){
      const left=length*start, span=length*fraction;
      face(c,[[left,-6],[left+span*.24,-8.5],[left+span,-6],[left+span*.77,-2.4],
        [left+span*.28,-2],[left+span*.12,-3.8]],'#ead5af');
    }
    for(const centre of [.43,.78]){
      const x=length*centre;
      const split=[[x-5,-10],[x-1,-5],[x-3,-1],[x+2,2],[x-.5,8]];
      stroke(c,split,'#725d4c',2.4+stress*1.8);
      stroke(c,[[x-3,-1],[x+4,-3],[x+10,-2]],'#725d4c',1.7+stress);
    }
  }
  function sinkingBubbles(c,length,time,phase,amount,reducedMotion) {
    const count=Math.ceil(amount*5);
    for(let i=0;i<count;i++){
      const p=reducedMotion?.46:positive(time*(.86+i*.075)+phase+i*.421,1);
      const x=length*(.15+positive(i*.236+phase*.09,.73))+Math.sin(i+p*4)*2;
      const y=(i%2?-3:8)-p*(6+i*.7);
      const radius=1.6+p*2;
      ring(c,x,y,radius,radius*.87,'#d1f3ecb3',1.25);
    }
  }
  function submergedLog(c,length,recovery,time,phase,reducedMotion) {
    const radius=2.7+recovery*6.4;
    // Submerged timber has no warm, dry top or crest wake. The bleached log
    // becomes visible under the surface just before it can carry the rider.
    oval(c,length*.5,3,length*.49,radius,'#266f834d');
    if(recovery>0){
      c.save();c.globalAlpha*=recovery*.66;
      oval(c,length*.5,1,length*.50,radius,'#b7bb9d');
      ring(c,length-4,2,3+recovery*1.9,radius*.7,'#6c9e9d',1.2);
      stroke(c,[[length*.16,1],[length*.36,-.5],[length*.46,1]],'#deebe3',1.8);
      c.restore();
    }
    for(let j=0;j<2;j++){
      const t=reducedMotion?.5:positive(time*.67+phase+j*.50,1);
      c.save();c.globalAlpha*=.57*(1-t);
      ring(c,length*(.28+j*.40),2,7+t*11,2+t*4,'#cef1e6',1.5);
      c.restore();
    }
    sinkingBubbles(c,length,time,phase,1,reducedMotion);
  }
  function renderLog(c, log, clock, lane, reducedMotion) {
    const length = log.length * 64;
    const radius = 11.5;
    const direction = log.dir || 1;
    const phase = log.phase || 0;
    const time = reducedMotion ? 0 : clock;
    const weak = Boolean(log.weak);
    const stress = weak?clamp(log.sinkProgress||0,0,1):0;
    const rock = Math.sin(time * 2.5 + phase);
    const stern = direction > 0 ? 0 : length;
    const bow = length - stern;

    c.save();
    c.rotate(.159);
    c.scale(1.013, 1);
    if(log.submerged){
      submergedLog(c,length,clamp(log.surfaceProgress||0,0,1),time,phase,reducedMotion);
      c.restore();
      return;
    }
    oval(c, length / 2, 4, length / 2 + 10, 12, '#25697c46');
    // Draw this in the water frame so the hull bobs independently of its wake.
    for (const side of [-1, 1]) {
      const wobble = Math.sin(time * 2.8 + phase + side) * 2;
      stroke(c, [
        [stem(2), side * 6 + 3], [stem(12), side * 8 + 3],
        [stem(20), side * (10 + wobble) + 3], [stem(31), side * 13 + 3]
      ], '#c4eddfb0', 1.6);
      stroke(c, [[bow - direction * 8, side * 9], [bow + direction * 3, side * 6],
        [bow + direction * 6, side * 2]], '#e0f2daab', 1.8);
    }
    function stem(distance) { return stern - direction * distance; }
    if (!reducedMotion && lane.flipped !== null) {
      const age = clock - lane.flipped;
      if (age >= 0 && age < .65) {
        c.save();
        c.globalAlpha = 1 - age / .65;
        ring(c, bow, 3, 9 + age * 35, 5 + age * 13, '#e9ffec', 2);
        c.restore();
      }
    }
    c.save();
    if(stress>0){
      // Clip the bottom against a fixed waterline as the trunk takes on water.
      c.beginPath();c.rect(-10,-30,length+21,40);c.clip();
      const dip=stress*stress*12;
      const shiver=reducedMotion?0:stress*Math.sin(time*(11+stress*3)+phase)*1.9;
      c.translate(shiver,dip);
    }
    c.translate(0, reducedMotion ? 0 : rock * 1.7);
    const gradient = c.createLinearGradient(0, -radius, 0, radius);
    gradient.addColorStop(0, weak?'#d7c9ae':'#e2b580');
    gradient.addColorStop(.38, weak?'#bcaa92':'#c9925d');
    gradient.addColorStop(.80, weak?'#a3947d':'#a6724b');
    gradient.addColorStop(1, weak?'#7b796c':'#835c42');
    oval(c, 0, 0, 7, radius, '#a4744e');
    c.fillStyle = gradient;
    c.fillRect(0, -radius, length, radius * 2);
    for (let band = 0; band < 4; band++) {
      const y = -8 + band * 4.5 + rock * .9;
      for (let segment = 0; segment < 2; segment++) {
        const start = length * (segment * .42 + .09) + band * 2;
        const run = length * .18;
        stroke(c, [[start, y], [start + run * .42, y - .8], [start + run, y]],
          band === 0 ? '#eac492' : '#ae7a51', 1.3);
      }
    }
    oval(c, length, 0, 7.2, radius, '#ecc68f');
    for (let band = 1; band <= 3; band++) {
      ring(c, length + .3, rock * .65, band * 1.7, band * 3.1, '#aa794d', 1);
    }
    oval(c, length * .42, -4 + rock, 6, 2, '#9e7151');
    oval(c, length * .42, -4 + rock, 3, 1, '#d9ab7b');
    const twig = length * .74;
    if(weak){
      crackedBark(c,length,stress);
      stroke(c,[[twig,-9],[twig+2,-13],[twig+5,-14]],'#9e8d73',2.6);
    }else{
      stroke(c, [[twig, -9], [twig + 4, -17], [twig + 8, -18 + rock]], '#946d4e', 3);
      oval(c, twig + 9, -18 + rock, 4.3, 2.4, '#91ad6b', -.45 + rock * .14);
    }
    c.restore();
    if(stress>0){
      const waterline=9-Math.max(0,stress-.5)*1.4;
      stroke(c,[[length*.21,waterline],[length*.41,waterline+.4],[length*.57,waterline]],'#d4f5e4c4',1.6);
      sinkingBubbles(c,length,time,phase,stress,reducedMotion);
    }
    c.restore();
  }
  const paints=['#e38169','#f1cb73','#76b8ae','#a6a5cd','#ebe2cc'];
  function wheel(c, x, y, distance, radius = 5.5) {
    const [sx, sy] = local(x, y, radius + 1);
    oval(c, sx, sy, radius, radius * 1.08, '#283743', .14);
    oval(c, sx, sy, radius * .60, radius * .68, '#a4b5ac', .14);
    const angle = distance / radius;
    for (let spoke = 0; spoke < 3; spoke++) {
      const turn = angle + spoke * TAU / 3;
      stroke(c, [[sx, sy], [sx + radius * .48 * Math.cos(turn), sy + radius * .53 * Math.sin(turn)]],
        '#526775', 1.15);
    }
  }
  // Draw the same sculpted side profile on both sides of the chassis. The
  // connecting deck and windscreen give the curved silhouette depth in either direction.
  function coachwork(c,o,w,dir,color) {
    const van=o.type==='van', rocket=o.type==='rocket';
    const roof=van?41:rocket?26:34;
    const rear=van?-.44:-.36, crest=van?-.37:-.19, front=van?.31:rocket?.13:.17;
    function side(y,draw){
      c.save();c.transform(dir*w,dir*w*.16,0,-1,y*.4,-y*.68);draw();c.restore();
    }
    for(const y of [12,-12]){
      side(y,()=>{
        c.beginPath();c.moveTo(-.49,9);c.quadraticCurveTo(-.52,20,rear,21);
        c.bezierCurveTo(rear+.04,roof-3,crest-.02,roof,crest,roof);
        c.lineTo(front-.10,roof);
        c.bezierCurveTo(front-.01,roof,front+.045,roof-6,front+.13,21);
        c.bezierCurveTo(.47,20,.52,18,.49,10);
        c.quadraticCurveTo(.48,7,.41,7);c.lineTo(-.41,7);c.quadraticCurveTo(-.48,7,-.49,9);
        c.fillStyle=y>0?color:tint(color,.82);c.fill();
      });
      if(y>0){
        // Loft the top surface a slice at a time along the curved roofline.
        const profile=[[-.49,16],[rear,21],[crest-.055,roof-2],[crest,roof],
          [front-.10,roof],[front-.045,roof-1],[front+.13,21],[.43,19],[.49,16]];
        for(let i=1;i<profile.length;i++){
          const [x1,h1]=profile[i-1],[x2,h2]=profile[i];
          face(c,[local(dir*w*x1,-12,h1),local(dir*w*x2,-12,h2),local(dir*w*x2,12,h2),local(dir*w*x1,12,h1)],
            i===6?'#7599a5':tint(color,i===4?1.16:1.04));
        }
      }
    }
    side(-12.4,()=>{
      c.beginPath();c.moveTo(rear+.045,21);c.quadraticCurveTo(crest-.045,roof-3,crest,roof-3);
      c.lineTo(front-.1,roof-3);c.quadraticCurveTo(front-.035,roof-4,front+.074,21);
      c.closePath();c.fillStyle='#365667';c.fill();
    });
    stroke(c,[local(-dir*w*.075,-12.6,21),local(-dir*w*.10,-12.6,roof-3)],color,2.5);
    stroke(c,[local(-dir*w*.33,-12.6,15),local(dir*w*.36,-12.6,15)],tint(color,1.23),1.4);
    if(o.type==='taxi')block(c,0,0,12,6,roof,4,'#fff0c4');
    if(rocket)for(const y of [-5,5])stroke(c,[local(dir*w*.30,y,21),local(dir*w*.45,y,19)],'#fff3c5',2.6);
  }
  function vehicle(c,o,clock,night,reducedMotion){
    const w=o.length*64,dir=o.dir||1,isRocket=o.type==='rocket',isTruck=o.type==='truck',isVan=o.type==='van';
    const color=isRocket?'#e65b50':o.type==='taxi'?'#eac361':paints[(o.color||0)%paints.length];
    shadow(c,w*.53,11,.22);
    const phase = o.phase || 0;
    const wheelDistance = reducedMotion ? 0 : o.x * 64;
    const roadPhase = wheelDistance * .043 + phase;
    const waving = o.driver === 'weaver';
    const steer = waving && !reducedMotion ? Math.cos((clock * 2.6 + phase) * 1.52) : 0;
    if (waving) {
      // The skid marks stay on the pavement while the chassis leans into its turn.
      for (const side of [-1, 1]) {
        const tire = local(-dir * w * .31, side * 10, 0);
        const track = [];
        for (let i = 0; i < 6; i++) {
          const behind = i * 6;
          track.push([tire[0] - dir * behind,
            tire[1] - dir * behind * .16 + steer * behind * .15]);
        }
        stroke(c, track, '#273b4566', 2.4);
      }
    }
    c.save();
    c.rotate(-dir * steer * .10);
    if(night||isRocket){
      const lamp=local(dir*w*.49,0,7);
      face(c,[lamp,[lamp[0]+dir*63,lamp[1]+dir*9-12],[lamp[0]+dir*60,lamp[1]+dir*9+12]],'#ffe4a024');
    }
    if(isRocket){
      const tail=local(-dir*w*.47,0,13);
      const flare = reducedMotion ? 35 : 44 + 7 * Math.sin(clock * 19);
      const exhaust = (distance, y) => [tail[0] - dir * distance, tail[1] - dir * distance * .16 + y];
      face(c,[exhaust(0,-6),exhaust(flare*.55,-4),exhaust(flare,0),exhaust(flare*.58,4),exhaust(0,6)],'#ff9968');
      face(c,[exhaust(0,-4),exhaust(flare*.72,0),exhaust(0,4)],'#fff3b3');
      for (let j = 0; j < 3; j++) {
        const drift = reducedMotion ? .4 : positive(clock * 4 + j * .38, 1);
        const start = 15 + drift * 20;
        const y = (j - 1) * 9;
        stroke(c, [exhaust(start,y),exhaust(start + 28 + drift * 33,y)], '#ffe6b99e', 1.7);
      }
      const nose=local(dir*w*.52,0,12);
      stroke(c,[[nose[0]-dir*12,nose[1]-19],[nose[0]+dir*2,nose[1]],[nose[0]-dir*15,nose[1]+10]],'#fff5d8ad',2.2);
    }
    for (const axle of [-w * .32, w * .32]) wheel(c, axle, -13.5, wheelDistance, isTruck ? 7 : 5.8);
    if (isTruck) wheel(c, -dir * w * .21, -13.5, wheelDistance, 7);
    if (!reducedMotion) {
      c.translate(0, isTruck ? Math.sin(roadPhase) * 1.6 : Math.sin(roadPhase) * .55);
      c.rotate((isTruck ? .016 : .008) * Math.cos(roadPhase) + steer * .035);
    }
    if(isTruck){
      block(c,0,0,w,28,8,13,color);
      c.save();
      if (!reducedMotion) c.rotate(Math.sin(roadPhase - .75) * .011);
      block(c,-dir*12,0,w-27,29,16,29,'#e4dcc4');
      for(let j=0;j<5;j++){
        const wx=-dir*12+(j-2)*(w-37)/5;
        stroke(c,[local(wx,-14.6,21),local(wx,-14.6,37)],'#b4ad97',1.6);
      }
      c.restore();
      block(c,dir*(w/2-13),0,21,26,18,14,color);
      block(c,dir*(w/2-12),-12.5,14,1.6,23,7,'#3f6372');
    }else{
      coachwork(c,o,w,dir,color);
      for(const axle of [-w*.30,w*.30])wheel(c,axle,-13.5,wheelDistance,5.8);
    }
    for(let y of [-9,8]){
      block(c,dir*(w*.49),y,2,5,12,4,'#ffe9a6');
      block(c,-dir*(w*.49),y,2,4,12,3,'#d9685f');
    }
    if(waving && !reducedMotion){
      const p=local(-dir*w*.28,-14,8);
      for(let j=1;j<=3;j++){const k=positive(clock*2+j/3,1);oval(c,p[0]-dir*(j*6+k*9),p[1]+3-k*7,2+k*2,1.2+k,'#e9e5cf70');}
    }
    c.restore();
  }
  function railway(v,l,r){
    const {c,project,s,drawAt,world}=v;
    for(let x=-16;x<27;x+=.48)stroke(c,[project(x,r-.32),project(x,r+.32)],'#a48e78',6*s);
    for(let y of [-.20,.20]){
      stroke(c,[project(-17,r+y),project(29,r+y)],'#45525a',4.5*s);
      stroke(c,[project(-17,r+y,2),project(29,r+y,2)],'#babeb5',1.8*s);
    }
    const train=world.train(l);
    for(let x of [-.72,10.72])drawAt(x,r,()=>{
      block(c,0,0,4,4,0,31,'#efe3b6');block(c,0,0,4,4,12,7,'#aa7658');
      block(c,0,0,14,5,30,8,'#44525a');const p=local(0,-4,34);
      for(let i=0;i<2;i++)oval(c,p[0]+i*7-4,p[1],2.7,2.7,(train.active||train.warning)&&Math.floor(world.time*5)%2===i?'#ff9b69':'#93675f');
    });
    if(train.active)for(let j=0;j<7;j++)drawAt(train.x-j*2,r,()=>{
      const clr=j?'#d78768':'#e3b568';
      shadow(c,60,14);block(c,0,0,120,35,5,31,clr);block(c,0,0,117,32,35,4,'#e1d4b4');
      for(let k=0;k<4;k++)block(c,-41+k*24,-17.8,15,1,19,10,'#678996');
      block(c,0,-18.4,115,1.8,11,3,'#f3dfb1');
    });
  }
  function cue(v,l,r){
    const warning=v.world.laneCue&&v.world.laneCue(l);
    if(!warning)return;
    const {c,project,s}=v;
    const dir=warning.dir||1,upcoming=Math.abs(r-v.world.visualRow)<4;
    const alpha=upcoming?.86:.50;
    const color=warning.kind==='rocket'?'#ffad6d':warning.kind==='log'?'#b9f6e4':'#ffe6a2';
    c.save();c.globalAlpha=alpha;
    for(let k=0;k<3;k++){
      const x=dir>0?-.1+k*.36:10.1-k*.36;
      stroke(c,[project(x-dir*.12,r-.16,2),project(x+dir*.06,r,2),project(x-dir*.12,r+.16,2)],color,2*s);
    }
    if(upcoming&&warning.kind==='rocket'&&warning.intensity>.35){
      // Road paint races in the same direction as the approaching express car.
      const chase=v.options.reducedMotion?0:positive(v.clock*2.6,1);
      for(let i=0;i<9;i++){
        const x=1+i+chase*dir;
        stroke(c,[project(x-dir*.18,r-.23,1),project(x,r-.12,1),project(x-dir*.18,r+.02,1)],'#ffe2ad80',2*s);
      }
    }
    // Near hazards get an in-world icon before they reach the player.
    const pos=project(dir>0?-.46:10.46,r+.22,28);
    const sx=clamp(pos[0],16*s,v.width-16*s),sy=pos[1];
    face(c,[[sx,sy-12*s],[sx+11*s,sy],[sx,sy+12*s],[sx-11*s,sy]],'#354957');
    face(c,[[sx,sy-9*s],[sx+8*s,sy],[sx,sy+9*s],[sx-8*s,sy]],color);
    c.fillStyle='#3c5053';c.textAlign='center';c.font='bold '+(11*s)+'px sans-serif';
    c.fillText(warning.kind==='reverse'||warning.kind==='log'?'↔':'!',sx,sy+4*s);c.restore();
  }
  function splash(c,t,wide=false){
    for(let j=0;j<2;j++){
      const phase=positive(t*1.7+j*.5,1);
      c.save();c.globalAlpha=(1-phase)*.85;ring(c,0,4,11+phase*(wide?42:18),4+phase*8,'#d1f8eb',2);c.restore();
    }
  }
  function flyingShoes(c,age,dir,reducedMotion) {
    // The shoes keep flying after the animal has already landed.
    for(const side of [-1,1]){
      const delay=side===1?.07:0;
      const t=clamp((age-delay)/.86,0,1);
      if(age<delay)continue;
      const flight=Math.sin(t*Math.PI)*(side===1?62:43)*(reducedMotion?.4:1);
      const x=side*(8+t*(side===1?48:42))+dir*13*t;
      c.save();c.translate(x,-3-flight+t*4);
      c.rotate(side*(reducedMotion?.55:TAU*.85)*t);
      c.scale(side,1);
      face(c,[[-6,-5],[-2,-8],[2,-7],[3,-3],[8,-2],[9,1],[-6,1]],'#ff815b');
      stroke(c,[[-6,2],[4,3],[9,2]],'#fff5cb',2.8);
      stroke(c,[[0,-4],[3,-5]],'#fff5cb',1.7);
      c.restore();
      if(t>.84){
        const sparkle=Math.sin((t-.84)/.16*Math.PI);
        if(sparkle>0)star(c,x+side*9,-6-flight,1+3*sparkle,'#fff0a9');
      }
    }
  }
  function landingMark(v,contact){
    const age=v.world.time-contact.time;
    const life=clamp(age/.32,0,1);
    const water=contact.kind==='river';
    const palette=style(contact.row);
    const road=contact.kind==='road'||contact.kind==='rail';
    const color=road?'#bbc0b5':palette===terrain[2]?'#f5ffff':
      palette===terrain[1]?'#efcf9e':palette===terrain[3]?'#9faeb1':'#a9c477';
    v.drawAt(contact.x,contact.row,c=>{
      c.globalAlpha*=Math.pow(1-life,.8);
      if(water){
        // On a log the rings spread from either side of the timber.
        const spread=v.options.reducedMotion?2:life*18;
        for(const side of [-1,1])ring(c,side*12,side*2+5,5+spread,2.4+spread*.28,'#d6f7eb',1.6,.16);
      }else if(v.options.reducedMotion){
        oval(c,-10,2,3.5,1.9,color);oval(c,10,4,3.5,1.9,color);
      }else{
        for(let i=0;i<6;i++){
          const side=i%2?1:-1,depth=i%3;
          const x=side*(6+depth*2+life*(9+depth*4))-contact.dx*life*7;
          const y=side*2+depth*1.6+contact.dy*life*6-Math.sin(life*Math.PI)*(3+depth*2);
          const radius=(2.2+depth*.6)*(1-life*.4);
          oval(c,x,y,radius,radius*.72,color,.16);
        }
      }
    });
  }
  function actor(v,id,state){
    const {world:w,c,drawAt,options}=v;
    const t=w.hop?w.hop.t:0,jump=Math.sin(t*Math.PI),sw=w.swing?Math.sin(w.swing.t*Math.PI):0;
    const dead=!!w.dead,crashAge=options.crashTime||0;
    const water=dead&&w.crashKind==='water';
    const motion=options.reducedMotion?.25:1;
    const recovery=clamp((w.time-state.landedAt)/.16,0,1);
    const land=(1-recovery)*(1-recovery)*(1-jump)*motion;
    const arc=id==='frog'?40:id==='rabbit'?36:id==='penguin'?20:29;
    const h=(jump*arc+sw*130)*(options.reducedMotion?.5:1);
    if(w.swing)drawSwingWeb(v,h);
    drawAt(w.visualX,w.visualRow,()=>{
      if(w.swimming||water)splash(c,water?crashAge:w.time,water);
      else if(!dead){const shrink=1-Math.min(.5,h/270);shadow(c,18*shrink,7*shrink);}
      if(w.sprint>0)for(let j=0;j<4;j++){
        const phase=positive(w.time*4+j/4,1),x=(j%2?1:-1)*(9+j);
        c.save();c.globalAlpha=1-phase;stroke(c,[[x,phase*18],[x-6,phase*18+10]],'#fff2a9',2.6);c.restore();
      }
      c.save();c.translate(0,-h*(dead?1-clamp(crashAge/.3,0,1):1));
      if(w.swimming&&!dead){
        c.beginPath();c.rect(-40,-100,80,100);c.clip();c.translate(0,22);
        c.rotate(Math.sin(w.time*8)*.08);
      }
      if(w.hop){
        const lateral=w.hop.toX-w.hop.x,forward=w.hop.toRow-w.hop.row;
        // Lean into the projected movement while keeping the head aimed at the road.
        c.rotate(jump*(lateral*.20+forward*.085)*motion);
      }else if(!dead&&state.contacts.length){
        const contact=state.contacts[state.contacts.length-1];
        c.rotate(-land*(contact.dx*.10+contact.dy*.045));
      }
      if(w.swing)c.rotate(Math.sin(w.swing.t*TAU)*.22);
      if(dead){
        const u=clamp(crashAge/(water?.73:.87),0,1),dir=w.crashDir||1;
        if(water){
          c.beginPath();c.rect(-65,-100,130,102);c.clip();
          c.translate(0,u*76);c.rotate(Math.sin(u*TAU)*.25);
        }else{
          const strong=w.crashKind==='rocket'||w.crashKind==='train';
          const distance=options.reducedMotion?18:strong?200:142;
          const height=options.reducedMotion?13:strong?136:101;
          const bounce=clamp((crashAge-.87)/.35,0,1);
          const dx=dir*distance*(u+.18*bounce);
          const lift=4*u*(1-u)*height+4*bounce*(1-bounce)*height*.22;
          oval(c,dx,dx*.12+2,17-lift*.055,5-lift*.018,'#283b4438',.13);
          if(!options.reducedMotion&&u>.08&&u<.96){
            for(let i=0;i<3;i++){
              const prev=Math.max(0,u-.08-i*.025),offset=(i-1)*7;
              stroke(c,[[dir*distance*prev,offset-4*prev*(1-prev)*height-13],
                [dx-dir*10,offset-lift-13]],'#fff1ba98',2);
            }
          }
          c.translate(dx,dx*.12-lift);
          c.rotate(dir*(options.reducedMotion?.55:(strong?8.5:6.9))*(u+.09*bounce));
          if(u<.12)c.scale(1.32-u*2,.73+u*2);
        }
      }
      drawAnimal(c,id,{jump:jump*motion,clock:w.time,swim:!!w.swimming,land,phase:t,stride:state.stride,motion,yaw:state.yaw});c.restore();
      if(w.swimming&&!dead){stroke(c,[[-17,1],[-9,2],[0,3],[9,4],[14,3]],'#e1f9e8',2);}
      if(dead){
        if(w.crashKind==='rocket')flyingShoes(c,crashAge,w.crashDir||1,options.reducedMotion);
        const u=Math.min(1,crashAge/.7);
        for(let j=0;j<7;j++){
          const angle=j*TAU/7+u*.6,dist=17+u*36;
          const x=Math.cos(angle)*dist,y=-22+Math.sin(angle)*dist*.63;
          if(water)oval(c,x,y,2.4,3.8,'#c7f5ed',angle);
          else star(c,x,y,3.5+2*Math.sin(u*Math.PI),'#ffe6a2');
        }
      }
    });
  }
  function ambient(v) {
    if(v.options.reducedMotion)return;
    const {c,width,height,s,clock,world}=v;
    const b=style(world.visualRow);
    if(b===terrain[2]){
      for(let j=0;j<26;j++){
        const x=positive(width*hash(j,87)+clock*(8+j%4)*s,width);
        const y=positive(height*hash(j,164)+clock*(14+j%8)*s+world.camera*13*s,height);
        oval(c,x,y,(1+j%2)*s,(1+j%2)*s,'#fffef9bb');
      }
    }else if(b===terrain[0]){
      // A pair of butterflies lives at the edge of each meadow, off the playable path.
      const row=Math.floor(world.visualRow/7)*7;
      for(const [i,x] of [-1.3,11.5].entries()){
        v.drawAt(x+.32*Math.sin(clock*.85+i),row+Math.cos(clock+i)*.3,()=>{
          const flap=1+Math.abs(Math.sin(clock*12+i))*2.3,y=-30+4*Math.sin(clock*2+i);
          for(const side of [-1,1])oval(c,side*flap,y,flap,3.8,'#ffc86a',side*.5);
          stroke(c,[[0,y-2],[0,y+2]],'#795d4b',1.4);
        });
      }
    }else if(b===terrain[3]){
      for(let i=0;i<7;i++){
        const r=Math.floor(world.camera/9)*9+(i%4)*1.9;
        v.drawAt(i%2?11.6:-1.4,r,()=>{
          const flicker=.5+.5*Math.sin(clock*1.7+i);
          oval(c,Math.sin(clock+i)*14,-9-12*flicker,1+flicker,1+flicker,'#ffe99c');
        });
      }
    }
  }
  function paint(canvas,world,id='chick',options={}){
    if(!canvas||!world)return;
    const v=layout(canvas,world,options),{c,width,height,s,project,drawAt}=v;
    let state=states.get(world);
    const facing=world.facing===-1?1:0;
    if(!state||world.time<state.time){
      state={hop:null,stride:-1,landedAt:-2,contacts:[],turn:facing,time:world.time};
      states.set(world,state);
    }
    // Track continuous progress in either direction so a second input can
    // reverse an unfinished turn without resetting the animal's pose.
    const travel=Math.max(0,world.time-state.time)/.14;
    state.turn=options.reducedMotion?facing:state.turn+clamp(facing-state.turn,-travel,travel);
    state.yaw=Math.PI*state.turn*state.turn*(3-2*state.turn);
    state.time=world.time;
    if(state.hop&&state.hop!==world.hop&&!world.dead&&world.row===state.hop.toRow){
      state.landedAt=world.time;
      state.contacts.push({x:state.hop.toX,row:world.row,time:world.time,kind:world.lane(world.row).kind,
        dx:state.hop.toX-state.hop.x,dy:state.hop.toRow-state.hop.row});
    }
    while(state.contacts.length&&world.time-state.contacts[0].time>.32)state.contacts.shift();
    if(world.hop&&state.hop!==world.hop)state.stride*=-1;
    state.hop=world.hop;
    c.fillStyle=style(world.camera).land[0];c.fillRect(0,0,width,height);
    const near=Math.floor(world.camera)-Math.ceil((height*.30/s+width*.13/s)/43.52)-3;
    const far=Math.ceil(world.camera)+Math.ceil((height*.72/s+width*.13/s)/43.52)+3;
    const xspan=Math.ceil(width/(s*64))+12;
    for(let r=far;r>=near;r--){
      const l=world.lane(Math.max(0,r)),b=style(r),kind=r<0?'grass':l.kind;
      let base=b.land[positive(r,2)];
      if(kind==='river')base=b.water;if(kind==='road'||kind==='rail')base=b.road;
      face(c,[project(-xspan,r-.52),project(xspan,r-.52),project(xspan,r+.52),project(-xspan,r+.52)],base);
      if(kind==='grass'&&r>=0&&world.lane(r+1).kind!=='grass')
        stroke(c,[project(-xspan,r+.49),project(xspan,r+.49)],b.lip,2.2*s);
      roadside(v,r,l,b);
      if(kind==='rail')railway(v,l,r);
      if(kind==='river'||kind==='road'){
        for(const o of world.objects(l)){
          const centre=o.x+o.length*.5,p=project(centre,r);
          if(p[0]<-o.length*64*s-80||p[0]>width+o.length*64*s+80)continue;
          if(kind==='river')drawAt(o.x,r,()=>renderLog(c,o,world.time,l,options.reducedMotion));
          else drawAt(centre,r+(o.rowOffset||0),()=>vehicle(c,o,world.time,b===terrain[3],options.reducedMotion));
        }
      }
      if(r>=0)cue(v,l,r);
      for(const contact of state.contacts)if(contact.row===r)landingMark(v,contact);
      if(r===Math.round(world.visualRow)&&!world.swing&&(!world.dead||world.crashKind==='water'))actor(v,id,state);
    }
    if(world.swing||(world.dead&&world.crashKind!=='water'))actor(v,id,state);
    ambient(v);
    for(const [i,p] of (world.particles||[]).entries()){
      const pos=project(p.x,p.row,p.z);c.save();c.globalAlpha=clamp(p.life*.85,0,1);
      c.translate(...pos);c.rotate(p.life*3+i);c.fillStyle=['#ffe498','#f2a17f','#eaf1d5'][i%3];
      c.fillRect(-2*s,-1.4*s,4*s,2.8*s);c.restore();
    }
    const haze=c.createLinearGradient(0,0,0,height*.27);haze.addColorStop(0,'#d7e6dc38');haze.addColorStop(1,'#d7e6dc00');
    c.fillStyle=haze;c.fillRect(0,0,width,height*.27);
    drawCloseCall(v);
    c.restore();
  }
  window.HopArt={animals,roster:animals,paint,render:paint,portrait,biomeName:row=>style(row).name};
})();
