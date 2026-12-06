// Crystal geometry and animation.
// L-system rewriting loop adapted from Daniel Shiffman / Coding Train,
// Coding Challenge 16, MIT license (see licenses/CodingTrain-MIT.txt).
// https://github.com/CodingTrain/Coding-Challenges/blob/main/016_LSystem/P5/sketch.js
// Project-specific grammar, vowel mapping, cumulative tips and animation: existing AI-assisted prototype.
const crystalNodes = [], crystalBranches = [], crystalTips = [];
const CRYSTAL_SIZE = 240;
const CRYSTAL_FLIP_Y = false;
let crystalCanvas, crystalCtx;
let crystalScale = 1, crystalX = 0, crystalY = -22.5;
function initCrystal() {
  crystalNodes.push({x:0,y:0,tx:0,ty:0}, {x:0,y:0,tx:0,ty:-45});
  crystalBranches.push({a:0,b:1,depth:0});
  crystalTips.push({id:1,angle:-HALF_PI});
  crystalCanvas = document.createElement('canvas');
  crystalCanvas.width = crystalCanvas.height = CRYSTAL_SIZE;
  crystalCtx = crystalCanvas.getContext('2d', {willReadFrequently:true});
}
function makeCrystalLSystem() {
  const rules = [{ a: 'X', b: 'F[+X][-X]FX' }];
  let sentence = 'X';
  for (let generation = 0; generation < 3; generation++) {
    let nextSentence = '';
    for (let i = 0; i < sentence.length; i++) {
      let current = sentence.charAt(i);
      let found = false;
      for (let j = 0; j < rules.length; j++) {
        if (current === rules[j].a) {
          found = true;
          nextSentence += rules[j].b;
          break;
        }
      }
      if (!found) nextSentence += current;
    }
    sentence = nextSentence;
  }
  return sentence;
}
function growCrystal(sentence, tint) {
  const colorId = crystalColorId(tint);
  if (!sentence.trim()) return;
  const vowels = sentence.toLowerCase().match(/[aeiou]/g) || [];
  const types = new Set(vowels).size;
  const angleStep = radians(18 + min(vowels.length,16)*0.7 + random(-3,3));
  const stepLength = 11 + types*0.8;
  let index = random()<0.7 ? floor(random(max(0,crystalTips.length-20),crystalTips.length)) : floor(random(crystalTips.length));
  const start = crystalTips.splice(index,1)[0];
  let current = start.id, angle = start.angle, depth = 0;
  const stack = [], oldCount = crystalNodes.length;
  for (const command of makeCrystalLSystem()) {
    if (command === 'F') {
      const parent = crystalNodes[current];
      const length = stepLength*random(0.8,1.2);
      const direction = angle+random(-0.05,0.05);
      const next = crystalNodes.length;
      crystalNodes.push({x:parent.x,y:parent.y,tx:parent.tx+cos(direction)*length,ty:parent.ty+sin(direction)*length});
      crystalBranches.push({a:current,b:next,depth,colorId});
      current=next;
    } else if (command === '+') angle+=angleStep;
    else if (command === '-') angle-=angleStep;
    else if (command === '[') {stack.push({id:current,angle,depth}); depth++;}
    else if (command === ']') {const saved=stack.pop(); current=saved.id; angle=saved.angle; depth=saved.depth;}
    else if (command === 'X') crystalTips.push({id:current,angle});
  }
  for (let i=1;i<oldCount;i++) if (random()<0.15) {
    crystalNodes[i].tx+=random(-4,4);
    crystalNodes[i].ty+=random(-4,4);
  }
}
function updateCrystal() {
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for (const p of crystalNodes) {
    p.x=lerp(p.x,p.tx,0.045); p.y=lerp(p.y,p.ty,0.045);
    minX=Math.min(minX,p.tx); maxX=Math.max(maxX,p.tx);
    minY=Math.min(minY,p.ty); maxY=Math.max(maxY,p.ty);
  }
  const targetScale=Math.min(200/Math.max(1,maxX-minX),200/Math.max(1,maxY-minY),1.6);
  crystalScale=lerp(crystalScale,targetScale,0.035);
  crystalX=lerp(crystalX,(minX+maxX)/2,0.035);
  crystalY=lerp(crystalY,(minY+maxY)/2,0.035);
}

// CRYC: same 3600 bytes as the working color firmware. Each byte stores
// one palette index (low nibble) and four 1px subpixels (high nibble).
// The 120 x 120 subpixel lattice has a 1px gap.
const CRYSTAL_TILE_PITCH = 2;
const CRYSTAL_TILE_GAP = 1;
const CRYSTAL_PALETTE = [[0,0,0],[244, 183, 195],[195, 182, 230],[181, 211, 241],[250, 217, 171],[249, 237, 177],[216, 194, 229],[246, 195, 169],[186, 221, 220],[255,255,255]];
const CRYSTAL_MONO = new URLSearchParams(location.search).get('mono') === '1';
function crystalColorId(tint) {
  if (!Array.isArray(tint)) return 9;
  const i=CRYSTAL_PALETTE.findIndex((rgb,k)=>k>0&&k<9&&rgb.every((v,j)=>v===tint[j]));
  return i>0?i:9;
}
function crystalMosaicCells(flipY = false) {
  const pitch=CRYSTAL_TILE_PITCH, cells=CRYSTAL_SIZE/pitch;
  const occupied=new Uint8Array(cells*cells);
  const project=p=>({x:120+(p.x-crystalX)*crystalScale,
                     y:120+(p.y-crystalY)*crystalScale*(flipY?-1:1)});
  function stamp(x,y,id) {
    const gx=Math.floor(x/pitch),gy=Math.floor(y/pitch);
    if(gx<0||gy<0||gx>=cells||gy>=cells) return;
    const i=gy*cells+gx;
    // Preserve the older contribution where two branches share a cell.
    if(!occupied[i]) occupied[i]=id;
  }
  for(const b of crystalBranches) {
    const a=project(crystalNodes[b.a]),d=project(crystalNodes[b.b]);
    const id=Number.isInteger(b.colorId)&&b.colorId>=1&&b.colorId<=9?b.colorId:9;
    // One-cell-wide Bresenham path, avoiding doubled rows at grid corners.
    let x0=Math.floor(a.x/pitch),y0=Math.floor(a.y/pitch);
    const x1=Math.floor(d.x/pitch),y1=Math.floor(d.y/pitch);
    const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0);
    const sx=x0<x1?1:-1,sy=y0<y1?1:-1;
    let err=dx+dy;
    for (;;) {
      stamp(x0*pitch,y0*pitch,id);
      if(x0===x1&&y0===y1)break;
      const e=2*err;
      if(e>=dy){err+=dy;x0+=sx;}
      if(e<=dx){err+=dx;y0+=sy;}
    }
  }
  return occupied;
}
function crystalPackedCells(flipY=false) {
  const grid=crystalMosaicCells(flipY), packed=new Uint8Array(3600);
  // Retain a single palette index per original 4x4 tile, as before.
  // At overlaps the first occupied subcell supplies the color; all subpixels
  // still keep their geometry. The palette is unchanged.
  for(let y=0;y<120;y++)for(let x=0;x<120;x++){
    const id=grid[y*120+x];if(!id)continue;
    const i=(y>>1)*60+(x>>1), bit=(y&1)*2+(x&1);
    if(!packed[i])packed[i]=id;
    packed[i]|=1<<(4+bit);
  }
  return packed;
}
function drawCrystalMosaic(ctx,w,h,ink,flipY=false) {
  const ox=Math.floor((w-CRYSTAL_SIZE)/2),oy=Math.floor((h-CRYSTAL_SIZE)/2);
  const packed=crystalPackedCells(flipY);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  let previous=-1;
  for(let i=0;i<packed.length;i++){
    const id=packed[i]&15,mask=packed[i]>>4;if(!id)continue;
    if(id!==previous){
      ctx.fillStyle=ink==='color'?`rgb(${CRYSTAL_PALETTE[id].join(',')})`:ink;
      previous=id;
    }
    for(let k=0;k<4;k++)if(mask&(1<<k)){
      ctx.fillRect(ox+(i%60)*4+(k&1)*2,oy+Math.floor(i/60)*4+(k>>1)*2,1,1);
    }
  }
  ctx.restore();
}
function makeCrystalPacket() {
  if(!CRYSTAL_MONO){
    const grid=crystalPackedCells(CRYSTAL_FLIP_Y);
    const packet=new Uint8Array(4+grid.length);
    packet.set([67,82,89,67]); // CRYC: same header and packet length
    packet.set(grid,4);
    return packet;
  }
  // Compatibility mode for the old firmware: append ?mono=1 to the URL.
  const ctx=crystalCtx;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
  drawCrystalMosaic(ctx,240,240,'#fff',CRYSTAL_FLIP_Y);
  const pixels=ctx.getImageData(0,0,240,240).data;
  const packet=new Uint8Array(7204);
  packet.set([67,82,89,83]); // CRYS
  for(let i=0;i<57600;i++)if(pixels[i*4]>80)packet[4+(i>>3)]|=128>>(i&7);
  return packet;
}
