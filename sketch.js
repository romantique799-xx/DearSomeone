// Dear Someone — exhibition edition. p5.js global mode.
// Existing crystal, serial, session and printer modules are unchanged.
let memories = [];
let answerInput;
const MOSAIC = {
  initialTextMs: 7000,
  foldMs: 1500,
  revealMs: 5000,
  fadeMs: 1800,
  colors: [[244,183,195],[195,182,230],[181,211,241],
           [250,217,171],[249,237,177],[216,194,229],[246,195,169],[186,221,220]]
};
let pointer = null;
let centre = {};
let artCanvas;
let titleFamily = 'Merchant Copy';
const TITLE = 'Dear Someone,';
function loadTitleTypeface() {
  // Use the supplied typeface if it is placed beside index.html.
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  const face = new FontFace('DearSomeoneTitle', 'url("./Test2VF.ttf")');
  face.load().then(loaded => {
    document.fonts.add(loaded);
    titleFamily = 'DearSomeoneTitle';
    positionInput();
    for (const m of memories) placeOutsideCentre(m);
  }).catch(() => { /* Keep Merchant Copy if the optional file is absent. */ });
}
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const ease = t => {t=clamp(t,0,1); return t*t*(3-2*t);};
const nowMs = () => performance.now();

function setup() {
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  artCanvas = createCanvas(windowWidth, windowHeight);
  pixelDensity(1);
  artCanvas.elt.style.display = 'block';
  answerInput = createInput('');
  answerInput.style('background','transparent');
  answerInput.style('color','white');
  answerInput.style('border','1px solid rgba(255,255,255,0.72)');
  answerInput.style('border-radius','0');
  answerInput.style('padding','6px 12px');
  answerInput.style('outline','none');
  answerInput.style('box-sizing','border-box');
  answerInput.style('font-family','"Merchant Copy", monospace');
  answerInput.style('z-index','10');
  positionInput();
  loadTitleTypeface();
  initCrystal();
  initSerial();
  restoreCrystalSession();
  for (const m of memories) prepareMemory(m, true);
  initArchivePanel();
  window.addEventListener('pagehide', saveCrystalSession);
  answerInput.elt.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      submitAnswer();
    }
  });
  artCanvas.elt.addEventListener('pointermove', e => {
    const r = artCanvas.elt.getBoundingClientRect();
    const next = {x:(e.clientX-r.left)*width/r.width,y:(e.clientY-r.top)*height/r.height};
    const previous = pointer || next;
    const t = nowMs();
    for (const m of memories) {
      const inside = hitTile(m,next,next);
      if (!m.inside && hitTile(m,previous,next)) revealMemory(m,t);
      m.inside = inside;
    }
    pointer = next;
  });
  artCanvas.elt.addEventListener('pointerleave', () => {
    pointer = null;
    for (const m of memories) m.inside = false;
  });
}

function submitAnswer() {
  const sentence = answerInput.value().trim();
  if (!sentence) return;
  const m = {sentence, submittedAt:new Date().toISOString(), seed:random(100000), x:random(width), y:random(height)};
  prepareMemory(m, false);
  // Start clear of the central question, when there is room.
  for (let i=0;i<24 && overlapsCentre(m,m.x,m.y);i++) {
    m.x=random(width); m.y=random(height); constrainMemory(m);
  }
  memories.push(m);
  growCrystal(sentence,m.tint);
  requestCrystalGrowth();
  saveCrystalSession();
  answerInput.value('');
  setTimeout(() => printCrystal(), 2500); // original automatic printing
}

function prepareMemory(m, restored) {
  if (typeof m.sentence !== 'string') m.sentence = (m.lines || []).join(' ');
  if (!Number.isFinite(m.seed)) m.seed=random(100000);
  if (!Array.isArray(m.tint)) m.tint = MOSAIC.colors[Math.floor(random(MOSAIC.colors.length))].slice();
  m.muted = Boolean(m.muted);
  const angle=random(TWO_PI);
  m.speed=random(24,43); // pixels per second, uniform direction
  m.vx=Math.cos(angle)*m.speed;
  m.vy=Math.sin(angle)*m.speed;
  m.turn=random(-0.10,0.10);
  m.phase=restored?'tile':'initial';
  m.phaseAt=nowMs();
  m.inside=false;
  if (!Number.isFinite(m.x)) m.x=width/2;
  if (!Number.isFinite(m.y)) m.y=height/2;
  measureMemory(m);
  constrainMemory(m);
  placeOutsideCentre(m);
}

function measureMemory(m) {
  textFont('Merchant Copy');
  let size=clamp(width*0.024,22,40);
  const maxW=Math.max(50,Math.min(width*0.43,600,width-24));
  do {
    textSize(size);
    m.lines=wrapText(m.sentence,maxW);
    m.leading=size*1.28;
    m.w=Math.max(1,...m.lines.map(line=>textWidth(line)));
    m.h=m.lines.length*m.leading;
    if (m.h<height*0.38 && m.w<=width-24 || size<=8) break;
    size-=1;
  } while (size>=8);
  m.fontSize=size;
  m.tileSize=clamp(width*0.019,19,34);
}

function extents(m) {
  // Keep full text within the viewport even while it is a small tile.
  return {x:Math.min(width/2,Math.max(m.w/2,m.tileSize/2)+12),
          y:Math.min(height/2,Math.max(m.h/2,m.tileSize/2)+12)};
}
function constrainMemory(m) {
  const b=extents(m);
  m.x=clamp(m.x,b.x,width-b.x);
  m.y=clamp(m.y,b.y,height-b.y);
}
function overlapsCentre(m,x,y) {
  // Reserve the eventual text footprint even while the memory is folded.
  const rx=Math.max(m.tileSize/2,m.w/2);
  const ry=Math.max(m.tileSize/2,m.h/2);
  return Math.abs(x-width/2)<centre.w/2+rx+12 &&
         Math.abs(y-centre.y)<centre.h/2+ry+12;
}
function placeOutsideCentre(m) {
  if (!overlapsCentre(m,m.x,m.y)) return;
  const b=extents(m);
  const options=[{x:b.x,y:m.y},{x:width-b.x,y:m.y},
                 {x:m.x,y:b.y},{x:m.x,y:height-b.y}]
    .filter(p=>!overlapsCentre(m,p.x,p.y));
  options.sort((a,b)=>Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(b.x-m.x,b.y-m.y));
  if(options.length){m.x=options[0].x;m.y=options[0].y;}
}
function drift(m,dt) {
  // Symmetric small heading changes, with true reflected velocity at edges.
  const a=m.turn*dt;
  const vx=m.vx*Math.cos(a)-m.vy*Math.sin(a);
  const vy=m.vx*Math.sin(a)+m.vy*Math.cos(a);
  m.vx=vx; m.vy=vy;
  const oldX=m.x, oldY=m.y;
  const b=extents(m);
  m.x+=m.vx*dt; m.y+=m.vy*dt;
  if(m.x<b.x){m.x=b.x;m.vx=Math.abs(m.vx);}
  if(m.x>width-b.x){m.x=width-b.x;m.vx=-Math.abs(m.vx);}
  if(m.y<b.y){m.y=b.y;m.vy=Math.abs(m.vy);}
  if(m.y>height-b.y){m.y=height-b.y;m.vy=-Math.abs(m.vy);}
  // Bounce away from the central prompt rather than covering it.
  if (!overlapsCentre(m,oldX,oldY) && overlapsCentre(m,m.x,m.y)) {
    if (overlapsCentre(m,m.x,oldY)) {m.x=oldX;m.vx=-m.vx;}
    if (overlapsCentre(m,oldX,m.y)) {m.y=oldY;m.vy=-m.vy;}
    if (overlapsCentre(m,m.x,m.y)) {m.x=oldX;m.y=oldY;m.vx=-m.vx;m.vy=-m.vy;}
  }
}

function hitTile(m,a,b) {
  if (m.phase!=='tile' && m.phase!=='fade') return false;
  // Segment distance catches tiles even when a fast mouse sweep skips frames.
  const dx=b.x-a.x,dy=b.y-a.y;
  const d2=dx*dx+dy*dy;
  const t=d2?clamp(((m.x-a.x)*dx+(m.y-a.y)*dy)/d2,0,1):0;
  const radius=m.tileSize*0.72+4;
  return Math.hypot(a.x+dx*t-m.x,a.y+dy*t-m.y)<=radius;
}
function revealMemory(m,t) {
  if (m.phase==='tile' || m.phase==='fade') {
    m.phase='reveal'; m.phaseAt=t;
  }
}
function advanceMemory(m,t) {
  const elapsed=t-m.phaseAt;
  if (m.phase==='initial' && elapsed>=MOSAIC.initialTextMs) {m.phase='fold';m.phaseAt=t;}
  else if (m.phase==='fold' && elapsed>=MOSAIC.foldMs) {m.phase='tile';m.phaseAt=t;}
  else if (m.phase==='reveal' && elapsed>=MOSAIC.revealMs) {m.phase='fade';m.phaseAt=t;}
  else if (m.phase==='fade' && elapsed>=MOSAIC.fadeMs) {m.phase='tile';m.phaseAt=t;m.muted=true;}
}
function paintText(m,alpha) {
  if(alpha<=0) return;
  textFont('Merchant Copy');textSize(m.fontSize);textAlign(CENTER,CENTER);
  noStroke();fill(246,243,249,alpha);
  for(let i=0;i<m.lines.length;i++) text(m.lines[i],m.x,m.y+(i-(m.lines.length-1)/2)*m.leading);
}
function mutedColor(c,amount) {
  const gray=(c[0]+c[1]+c[2])/3*0.76;
  return c.map(v=>v+(gray-v)*amount);
}
function paintTile(m,alpha,muting) {
  const c=mutedColor(m.tint,muting);
  rectMode(CENTER);noStroke();fill(...c,alpha);
  rect(m.x,m.y,m.tileSize,m.tileSize);
}
function paintParticles(m,spread,alpha,muting,t) {
  const c=mutedColor(m.tint,muting);
  rectMode(CENTER);noStroke();
  const cell=m.tileSize/6;
  const rx=Math.min(165,Math.max(45,m.w*0.48));
  const ry=Math.min(95,Math.max(38,m.h*0.65));
  for(let i=0;i<36;i++) {
    const gx=(i%6-2.5)*cell, gy=(Math.floor(i/6)-2.5)*cell;
    const angle=i*2.399963+m.seed;
    const radius=0.35+((i*17)%31)/48;
    const px=gx*(1-spread)+Math.cos(angle)*rx*radius*spread+Math.sin(t*0.001+i)*5*spread;
    const py=gy*(1-spread)+Math.sin(angle)*ry*radius*spread+Math.cos(t*0.001+i)*5*spread;
    fill(...c,alpha*(0.65+(i%4)*0.11));
    rect(m.x+px,m.y+py,cell*(1-0.35*spread),cell*(1-0.35*spread));
  }
}
function paintMemory(m,t) {
  const e=t-m.phaseAt;
  if(m.phase==='initial') {paintText(m,245);return;}
  if(m.phase==='fold') {
    const p=ease(e/MOSAIC.foldMs);
    paintText(m,245*(1-p));paintParticles(m,1-p,255*p,0,t);return;
  }
  if(m.phase==='tile') {paintTile(m,255,m.muted?0.58:0);return;}
  if(m.phase==='reveal') {
    const p=ease(e/420);
    paintParticles(m,p,235,0,t);paintText(m,255*p);return;
  }
  if(m.phase==='fade') {
    const p=ease(e/MOSAIC.fadeMs);
    paintParticles(m,1-p,235,p*0.58,t);paintText(m,255*(1-p));
  }
}

function draw() {
  background(0);
  const t=nowMs(),dt=clamp(deltaTime/1000,0,0.05);
  for(const m of memories) {
    advanceMemory(m,t);
    drift(m,dt);
    if(pointer && m.phase==='tile') {
      const inside=hitTile(m,pointer,pointer);
      if(inside && !m.inside) revealMemory(m,t);
      m.inside=inside;
    }
  }
  // Draw tiles first so revealed sentences remain visible above them.
  for(const m of memories) if(m.phase==='tile') paintMemory(m,t);
  for(const m of memories) if(m.phase!=='tile') paintMemory(m,t);
  // Clean central area for the projection and input.
  rectMode(CENTER);noStroke();fill(0);
  rect(width/2,centre.y,centre.w,centre.h);
  // Use the measured ink bounds to align the title precisely with the input.
  const ctx = drawingContext;
  ctx.save();
  ctx.font = centre.font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.fillText(TITLE, centre.titleX, centre.baseline);
  ctx.restore();
  updateCrystal();
  sendCrystalIfNeeded();
}

// Keep existing session.js compatible; wrap whole words where possible.
function wrapText(sentence,maxWidth) {
  const lines=[];
  let current='';
  for(const word of sentence.trim().split(/\s+/)) {
    const next=current?current+' '+word:word;
    if(current && textWidth(next)>maxWidth){lines.push(current);current='';}
    if(textWidth(word)>maxWidth) {
      // Only break exceptionally long unspaced tokens, not ordinary words.
      for(const ch of Array.from(word)) {
        if(current && textWidth(current+ch)>maxWidth){lines.push(current);current='';}
        current+=ch;
      }
    } else current=current?current+' '+word:word;
  }
  if(current) lines.push(current);
  return lines.length?lines:[''];
}
function positionInput() {
  const ctx = drawingContext;
  let titleSize = clamp(Math.min(width*0.037,height*0.065),32,54);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const measure = () => {
    ctx.font = `${titleSize}px "${titleFamily}", monospace`;
    const m = ctx.measureText(TITLE);
    const left = Number.isFinite(m.actualBoundingBoxLeft) ? m.actualBoundingBoxLeft : 0;
    const right = Number.isFinite(m.actualBoundingBoxRight) ? m.actualBoundingBoxRight : m.width;
    return {left,right,ascent:m.actualBoundingBoxAscent || titleSize*0.75,
            descent:m.actualBoundingBoxDescent || 0, width:Math.max(1,left+right)};
  };
  let m = measure();
  if (m.width > width-32) {
    titleSize *= Math.max(1,width-32)/m.width;
    m = measure();
  }
  const font = ctx.font;
  ctx.restore();
  const w = Math.ceil(m.width);
  const h = clamp(titleSize*0.78,34,43);
  const gap = 14;
  const titleH = m.ascent+m.descent;
  const top = (height-titleH-gap-h)/2;
  const inputY = top+titleH+gap;
  centre = {w:w+32,h:titleH+gap+h+32,y:height/2,titleSize,font,
            titleX:width/2+(m.left-m.right)/2,baseline:top+m.ascent};
  answerInput.size(w,h);
  answerInput.position((width-w)/2,inputY);
  answerInput.style('font-size',clamp(titleSize*0.41,16,21)+'px');
}
function windowResized() {
  resizeCanvas(windowWidth,windowHeight);
  positionInput();pointer=null;
  for(const m of memories){measureMemory(m);constrainMemory(m);placeOutsideCentre(m);m.inside=false;}
}

// Private exhibition archive: Option/Alt + Shift + A toggles the panel.
// One local ZIP, no network, no changes to crystal or printer transport.
function initArchivePanel() {
  const panel = document.createElement('section');
  panel.style.cssText = 'display:none;position:fixed;top:18px;right:18px;z-index:9999;background:#151515;color:white;border:1px solid #777;padding:16px;width:240px;max-width:calc(100vw - 70px);font:13px/1.5 system-ui;box-shadow:0 4px 30px #0008';
  const heading = document.createElement('div');
  heading.textContent = 'Exhibition archive'; heading.style.fontWeight = '600';
  const count = document.createElement('div');
  count.style.cssText = 'color:#bbb;margin:6px 0 12px';
  const save = document.createElement('button'); save.textContent = 'Save checkpoint';
  const close = document.createElement('button'); close.textContent = 'Close';
  for (const b of [save,close]) b.style.cssText = 'background:#222;color:white;border:1px solid #888;padding:7px 10px;cursor:pointer;margin-right:8px;font:inherit';
  panel.append(heading,count,save,close); document.body.append(panel);
  const refresh = () => { count.textContent = `${memories.length} responses · current crystal`; };
  const hide = () => { panel.style.display='none'; answerInput.elt.focus(); };
  close.addEventListener('click',hide);
  save.addEventListener('click',()=>{
    try { exportExhibitionArchive(); hide(); }
    catch(error) { console.error(error); count.textContent='Archive failed — click Save to retry.'; }
  });
  window.addEventListener('keydown',e=>{
    if(e.altKey && e.shiftKey && e.code==='KeyA' && !e.repeat) {
      e.preventDefault();
      if(panel.style.display==='none') {refresh(); panel.style.display='block'; save.focus();}
      else hide();
    } else if(e.code==='Escape' && panel.style.display!=='none') {e.preventDefault();hide();}
  });
}
function archivePNGBytes(canvas) {
  const raw=atob(canvas.toDataURL('image/png').split(',')[1]);
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
function exportExhibitionArchive() {
  const savedAt=new Date().toISOString();
  const enc=new TextEncoder();
  const image=document.createElement('canvas'); image.width=image.height=240;
  const ctx=image.getContext('2d'); ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
  // Capture the current animated geometry using the same renderer as ESP32.
  drawCrystalMosaic(ctx,240,240,CRYSTAL_MONO?'#fff':'color',CRYSTAL_FLIP_Y);
  const large=document.createElement('canvas');large.width=large.height=1200;
  const lc=large.getContext('2d');lc.imageSmoothingEnabled=false;lc.drawImage(image,0,0,1200,1200);
  const responses=memories.map((m,i)=>({number:i+1,submittedAt:m.submittedAt||null,sentence:typeof m.sentence==='string'?m.sentence:(m.lines||[]).join(' '),color:m.tint||null}));
  // Exact text lives in JSON. Escape spreadsheet formulas in CSV only.
  const csvCell=value=>{let s=String(value??'');if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const csv='\uFEFF'+[['Number','Submitted at (UTC)','Response','RGB color'],...responses.map(r=>[r.number,r.submittedAt,r.sentence,r.color?.join(',')])].map(row=>row.map(csvCell).join(',')).join('\r\n');
  const snapshot={format:'Dear Someone archive v1',savedAt,responseCount:responses.length,responses,memories,nodes:crystalNodes,branches:crystalBranches,tips:crystalTips,scale:crystalScale,x:crystalX,y:crystalY};
  const files=[['crystal.png',archivePNGBytes(image)],['crystal-1200px.png',archivePNGBytes(large)],['responses.csv',enc.encode(csv)],['session.json',enc.encode(JSON.stringify(snapshot,null,2))]];
  const zip=archiveStoreZip(files);
  const url=URL.createObjectURL(new Blob([zip],{type:'application/zip'}));
  const a=document.createElement('a');a.href=url;a.download=`DearSomeone-${savedAt.replace(/[:.]/g,'-')}-${responses.length}-responses.zip`;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
// Minimal ZIP (store method) avoids adding an online library to the installation.
function archiveStoreZip(files) {
  const enc=new TextEncoder();const local=[],central=[];let offset=0,centralSize=0;
  function crc32(bytes){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
  for(const [filename,data] of files){
    const name=enc.encode(filename),crc=crc32(data);
    const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);h.set(name,30);
    const c=new Uint8Array(46+name.length),d=new DataView(c.buffer);
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,0x21,true);d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);c.set(name,46);
    local.push(h,data);central.push(c);offset+=h.length+data.length;centralSize+=c.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  const result=new Uint8Array(offset+centralSize+22);let pos=0;for(const part of [...local,...central,end]){result.set(part,pos);pos+=part.length;}return result;
}
