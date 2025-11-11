// script.js
// Johnson's algorithm + visualization and UI wiring

// ---------- Utility functions ----------
const $ = (id) => document.getElementById(id);
const logEl = $('log');
const canvas = $('canvas');
const ns = "http://www.w3.org/2000/svg";

function log(msg) {
  const p = document.createElement('div');
  p.textContent = msg;
  logEl.appendChild(p);
  logEl.scrollTop = logEl.scrollHeight;
}

function clearLog() {
  logEl.innerHTML = '';
}

// ---------- Graph parsing ----------
function parseEdges(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const edges = [];
  for (const line of lines) {
    const parts = line.split(/\s+/);
    if (parts.length < 3) continue;
    const u = Number(parts[0]), v = Number(parts[1]), w = Number(parts[2]);
    if (!Number.isFinite(u) || !Number.isFinite(v) || !Number.isFinite(w)) continue;
    edges.push({ u, v, w });
  }
  return edges;
}

// ---------- Bellman-Ford ----------
function bellmanFord(nNodes, edges, source) {
  // distances array length nNodes
  const INF = Infinity;
  const dist = Array(nNodes).fill(INF);
  dist[source] = 0;
  // relax edges up to nNodes - 1 times
  for (let i = 0; i < nNodes - 1; i++) {
    let changed = false;
    for (const e of edges) {
      if (dist[e.u] !== INF && dist[e.u] + e.w < dist[e.v]) {
        dist[e.v] = dist[e.u] + e.w;
        changed = true;
      }
    }
    if (!changed) break;
  }
  // check for negative cycle
  for (const e of edges) {
    if (dist[e.u] !== INF && dist[e.u] + e.w < dist[e.v]) {
      return null; // negative cycle detected
    }
  }
  return dist;
}

// ---------- Dijkstra (O(n^2) simple version) ----------
function dijkstra(nNodes, adj, src) {
  const INF = Infinity;
  const dist = Array(nNodes).fill(INF);
  const used = Array(nNodes).fill(false);
  dist[src] = 0;
  for (let i = 0; i < nNodes; i++) {
    let v = -1;
    for (let j = 0; j < nNodes; j++) {
      if (!used[j] && (v === -1 || dist[j] < dist[v])) v = j;
    }
    if (v === -1 || dist[v] === INF) break;
    used[v] = true;
    for (const e of adj[v]) {
      if (dist[v] + e.w < dist[e.to]) dist[e.to] = dist[v] + e.w;
    }
  }
  return dist;
}

// ---------- Johnson's algorithm ----------
function runJohnson(nNodes, edges, stepCallback=null) {
  // nNodes: number of nodes (0..nNodes-1). edges: [{u,v,w},...]
  // returns {allPairs: matrix or null if negative cycle, h: potentials}
  const INF = Infinity;
  // 1) Add super-source s = nNodes, edges s->i with w=0
  const s = nNodes;
  const edgesWithS = edges.map(e => ({...e}));
  for (let i = 0; i < nNodes; i++) edgesWithS.push({ u: s, v: i, w: 0 });

  if (stepCallback) stepCallback(`Running Bellman-Ford from super-source ${s}...`);
  const h = bellmanFord(nNodes + 1, edgesWithS, s);
  if (!h) {
    if (stepCallback) stepCallback('Negative cycle detected. Algorithm stops.');
    return { allPairs: null, h: null };
  }
  if (stepCallback) stepCallback(`Potential h[] = [${h.slice(0, nNodes).map(x=> x===INF ? 'Inf' : x).join(', ')}]`);

  // 2) Reweight edges: w' = w + h[u] - h[v]
  const reweighted = edges.map(e => ({ u: e.u, v: e.v, w: e.w + h[e.u] - h[e.v] }));
  if (stepCallback) {
    stepCallback('Reweighted edges (should be non-negative):');
    for (const e of reweighted) stepCallback(`  ${e.u} -> ${e.v} : ${e.w.toFixed(3)}`);
  }

  // 3) adjacency
  const adj = Array.from({length: nNodes}, ()=>[]);
  for (const e of reweighted) adj[e.u].push({ to: e.v, w: e.w });

  // 4) run dijkstra from each vertex
  const allPairs = Array.from({length: nNodes}, ()=>Array(nNodes).fill(INF));
  for (let u = 0; u < nNodes; u++) {
    if (stepCallback) stepCallback(`Running Dijkstra from ${u}...`);
    const dprime = dijkstra(nNodes, adj, u);
    for (let v = 0; v < nNodes; v++) {
      if (dprime[v] === INF) allPairs[u][v] = INF;
      else allPairs[u][v] = dprime[v] - h[u] + h[v]; // convert back
    }
  }

  if (stepCallback) stepCallback('Johnson completed.');
  return { allPairs, h };
}

// ---------- Visualization (SVG) ----------
function clearSVG() {
  while (canvas.firstChild) canvas.removeChild(canvas.firstChild);
}

function drawGraph(nNodes, edges) {
  clearSVG();
  const W = canvas.viewBox.baseVal.width || canvas.clientWidth || 760;
  const H = canvas.viewBox.baseVal.height || canvas.clientHeight || 420;
  const cx = W/2, cy = H/2;
  const radius = Math.min(150, Math.max(80, 30 * nNodes));

  // defs for arrow marker
  const defs = document.createElementNS(ns, 'defs');
  const marker = document.createElementNS(ns, 'marker');
  marker.setAttribute('id','arrow');
  marker.setAttribute('viewBox','0 0 10 10');
  marker.setAttribute('refX','9');
  marker.setAttribute('refY','5');
  marker.setAttribute('markerWidth','6');
  marker.setAttribute('markerHeight','6');
  marker.setAttribute('orient','auto-start-reverse');
  const path = document.createElementNS(ns,'path');
  path.setAttribute('d','M 0 0 L 10 5 L 0 10 z');
  marker.appendChild(path);
  defs.appendChild(marker);
  canvas.appendChild(defs);

  // compute node positions on a circle
  const pos = [];
  for (let i=0;i<nNodes;i++){
    const angle = (2*Math.PI*i)/nNodes - Math.PI/2;
    const x = cx + radius*Math.cos(angle);
    const y = cy + radius*Math.sin(angle);
    pos.push({x,y});
  }

  // draw edges (arrows)
  const edgeGroup = document.createElementNS(ns,'g');
  for (const e of edges) {
    const from = pos[e.u], to = pos[e.v];
    // line
    const line = document.createElementNS(ns,'line');
    const offset = 20; // so arrow ends outside node circle
    const dx = to.x - from.x, dy = to.y - from.y;
    const dist = Math.hypot(dx,dy) || 1;
    const sx = from.x + (dx/dist)*offset;
    const sy = from.y + (dy/dist)*offset;
    const ex = to.x - (dx/dist)*offset;
    const ey = to.y - (dy/dist)*offset;
    line.setAttribute('x1', sx);
    line.setAttribute('y1', sy);
    line.setAttribute('x2', ex);
    line.setAttribute('y2', ey);
    line.setAttribute('stroke','#334155');
    line.setAttribute('stroke-width','1.6');
    line.setAttribute('marker-end','url(#arrow)');
    edgeGroup.appendChild(line);

    // weight label at midpoint
    const mx = (sx + ex)/2, my = (sy + ey)/2;
    const t = document.createElementNS(ns,'text');
    t.setAttribute('x', mx);
    t.setAttribute('y', my - 6);
    t.setAttribute('font-size','12');
    t.setAttribute('text-anchor','middle');
    t.textContent = Number.isFinite(e.w) ? e.w : '?';
    edgeGroup.appendChild(t);
  }
  canvas.appendChild(edgeGroup);

  // draw nodes
  for (let i=0;i<nNodes;i++){
    const p = pos[i];
    const g = document.createElementNS(ns,'g');
    // circle
    const c = document.createElementNS(ns,'circle');
    c.setAttribute('cx', p.x);
    c.setAttribute('cy', p.y);
    c.setAttribute('r', 20);
    c.setAttribute('fill', '#fff');
    c.setAttribute('stroke', '#0f172a');
    c.setAttribute('stroke-width', '1');
    g.appendChild(c);
    // label
    const label = document.createElementNS(ns,'text');
    label.setAttribute('x', p.x);
    label.setAttribute('y', p.y + 5);
    label.setAttribute('font-size','13');
    label.setAttribute('text-anchor','middle');
    label.textContent = String(i);
    g.appendChild(label);
    canvas.appendChild(g);
  }
}

// ---------- Render result table ----------
function renderTable(allPairs) {
  const INF = Infinity;
  if (!allPairs) {
    $('resultTable').innerHTML = `<div style="color:#b91c1c;font-weight:600">Negative cycle detected — no valid all-pairs distances.</div>`;
    return;
  }
  const n = allPairs.length;
  const tbl = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const th0 = document.createElement('th'); th0.textContent = 'From \\ To'; headRow.appendChild(th0);
  for (let j=0;j<n;j++){ const th = document.createElement('th'); th.textContent = j; headRow.appendChild(th); }
  thead.appendChild(headRow); tbl.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (let i=0;i<n;i++){
    const tr = document.createElement('tr');
    const th = document.createElement('td'); th.textContent = i; th.style.fontWeight='600'; tr.appendChild(th);
    for (let j=0;j<n;j++){
      const td = document.createElement('td');
      const v = allPairs[i][j];
      td.textContent = v === INF ? '∞' : Number.isFinite(v) ? v.toFixed(3) : String(v);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  tbl.appendChild(tbody);
  const wrap = $('resultTable');
  wrap.innerHTML = '';
  wrap.appendChild(tbl);
}

// ---------- UI wiring ----------
$('runBtn').addEventListener('click', () => {
  clearLog();
  const n = Math.max(1, Math.floor(Number($('nInput').value) || 0));
  const edges = parseEdges($('edgeInput').value);
  log(`Vertices: ${n}  Edges: ${edges.length}`);
  drawGraph(n, edges);
  const { allPairs, h } = runJohnson(n, edges, (msg)=> log(msg));
  renderTable(allPairs);
});

$('resetBtn').addEventListener('click', () => {
  clearLog();
  $('resultTable').innerHTML = 'Run the algorithm to see results.';
  const n = Math.max(1, Math.floor(Number($('nInput').value) || 0));
  const edges = parseEdges($('edgeInput').value);
  if (edges.length) drawGraph(n, edges);
});

$('stepBtn').addEventListener('click', () => {
  // step-by-step: we re-run but display more verbose timing
  clearLog();
  const n = Math.max(1, Math.floor(Number($('nInput').value) || 0));
  const edges = parseEdges($('edgeInput').value);
  log(`Vertices: ${n}  Edges: ${edges.length}`);
  drawGraph(n, edges);
  // step callback includes timeout to let user read logs (simple)
  let messages = [];
  runJohnson(n, edges, (msg) => {
    messages.push(msg);
  });
  // show messages one-by-one with delay
  let i=0;
  function showNext() {
    if (i>=messages.length) return;
    log(messages[i++]);
    setTimeout(showNext, 400);
  }
  showNext();
});

// initial draw
(function init(){
  const n = Math.max(1, Math.floor(Number($('nInput').value) || 5));
  const edges = parseEdges($('edgeInput').value);
  if (edges.length) drawGraph(n, edges);
})();
