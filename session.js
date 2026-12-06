// AI-assisted: preserve local tab state on refresh.
const CRYSTAL_SESSION_KEY = "memory-crystal-session-v2";

function saveCrystalSession() {
  try {
    sessionStorage.setItem(CRYSTAL_SESSION_KEY, JSON.stringify({
      memories, nodes: crystalNodes, branches: crystalBranches, tips: crystalTips,
      scale: crystalScale, x: crystalX, y: crystalY
    }));
  } catch (e) { console.warn('Could not save session', e); }
}

function restoreCrystalSession() {
  try {
    const raw = sessionStorage.getItem(CRYSTAL_SESSION_KEY);
    if (!raw) return;
    const state = JSON.parse(raw);
    if (!Array.isArray(state.memories) || !state.nodes?.length || !state.tips?.length || !Array.isArray(state.branches)) return;
    memories = state.memories;
    textFont("Merchant Copy");
    textSize(30);
    for (const m of memories) {
      // Older sessions have character-wrapped lines but no original sentence.
      // Preserve their exact content; only new or recorded raw sentences are rewrapped.
      if (typeof m.sentence === 'string') {
        m.lines = wrapText(m.sentence, min(260, width - 30));
        m.w = max(...m.lines.map(line => textWidth(line)));
        m.h = m.lines.length * 24;
      }
    }
    crystalNodes.length = crystalBranches.length = crystalTips.length = 0;
    for (const node of state.nodes) crystalNodes.push({...node, x:node.tx, y:node.ty});
    for (const b of state.branches) crystalBranches.push(b);
    for (const t of state.tips) crystalTips.push(t);
    crystalScale = state.scale;
    crystalX = state.x;
    crystalY = state.y;
    requestCrystalGrowth();
  } catch(e) { console.warn('Could not restore session', e); }
}
