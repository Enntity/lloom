import { buildMemoryMap } from './dashboard-memory.mjs';
import { presenceStyles, presenceNav, presenceViews } from './dashboard-presence.mjs';
import { sceneStyles, sceneScript } from './dashboard-scene.mjs';
import { presenceScript } from './dashboard-presence-client.mjs';

const DASHBOARD_HTML = String.raw`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>LLooM</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #101215;
      --band: #16191e;
      --panel: #1c2027;
      --line: #333945;
      --text: #f2f5f7;
      --muted: #99a3b0;
      --accent: #2fe6c8;
      --accent-2: #8fb4ff;
      --warn: #f3bd4f;
      --bad: #ff6f7d;
      --ok: #42d77d;
      --shadow: 0 18px 60px rgba(0, 0, 0, .28);
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 14px;
      line-height: 1.45;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-width: 320px;
      background:
        linear-gradient(180deg, rgba(47, 230, 200, .05), transparent 260px),
        var(--bg);
      color: var(--text);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      padding: 22px 28px;
      border-bottom: 1px solid var(--line);
      background: rgba(16, 18, 21, .9);
      position: sticky;
      top: 0;
      z-index: 5;
      backdrop-filter: blur(18px);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .mark {
      width: 28px;
      height: 28px;
      border: 1px solid rgba(47, 230, 200, .7);
      display: grid;
      place-items: center;
      color: var(--accent);
      font-weight: 800;
      box-shadow: 0 0 22px rgba(47, 230, 200, .18);
    }
    h1 {
      margin: 0;
      font-size: 18px;
      letter-spacing: 0;
      white-space: nowrap;
    }
    main {
      width: 100%;
      margin: 0 auto;
      padding: 14px;
      display: grid;
      gap: 14px;
    }
    .topline {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
    }
    button, input, select {
      font: inherit;
    }
    button {
      border: 1px solid var(--line);
      background: #222832;
      color: var(--text);
      padding: 8px 11px;
      min-height: 36px;
      cursor: pointer;
      border-radius: 6px;
    }
    button:hover { border-color: var(--accent); }
    button.primary {
      background: #0b6b60;
      border-color: #139383;
    }
    button.danger:hover { border-color: var(--bad); }
    input, select {
      width: 100%;
      min-height: 36px;
      border: 1px solid var(--line);
      background: #11151b;
      color: var(--text);
      padding: 8px 10px;
      border-radius: 6px;
    }
    label {
      display: grid;
      gap: 6px;
      color: var(--muted);
      font-size: 12px;
      letter-spacing: .02em;
      text-transform: uppercase;
    }
    .grid {
      display: grid;
      gap: 22px;
    }
    .grid.two {
      grid-template-columns: minmax(0, 1fr) minmax(360px, .72fr);
    }
    .band {
      background: var(--band);
      border: 1px solid var(--line);
      box-shadow: var(--shadow);
      min-width: 0;
    }
    .band h2 {
      margin: 0;
      font-size: 15px;
      letter-spacing: 0;
    }
    .band-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 16px;
      border-bottom: 1px solid var(--line);
    }
    .band-body {
      padding: 16px;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .stat {
      background: var(--panel);
      border: 1px solid var(--line);
      padding: 14px;
      min-height: 82px;
    }
    .stat strong {
      display: block;
      font-size: 21px;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }
    .stat span {
      color: var(--muted);
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: .02em;
    }
    .live-grid { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:12px; }
    .metric-value { font-size:26px; font-weight:800; letter-spacing:-.04em; }
    .metric-sub { color:var(--muted); font-size:12px; margin-top:4px; }
    .chart { width:100%; height:150px; display:block; overflow:visible; }
    .chart-line { fill:none; stroke:var(--accent); stroke-width:2.5; vector-effect:non-scaling-stroke; }
    .chart-area { fill:url(#activity-gradient); opacity:.45; }
    .connection-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(270px,1fr)); gap:12px; }
    .connection { background:var(--panel); border:1px solid var(--line); padding:14px; min-width:0; }
    .connection.live { border-color:rgba(47,230,200,.65); box-shadow:inset 3px 0 var(--accent); }
    .connection-head { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
    .connection-model { font-weight:750; overflow-wrap:anywhere; }
    .connection-stats { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-top:14px; }
    .connection-stats strong { display:block; font-size:17px; }
    .connection-stats span { color:var(--muted); font-size:10px; text-transform:uppercase; }
    .fabric-card { position:relative; overflow:hidden; background:#080c0d; border:1px solid rgba(47,230,200,.38); min-height:270px; box-shadow:inset 0 0 70px rgba(47,230,200,.045),0 0 28px rgba(47,230,200,.07); }
    .fabric-card::before { content:""; position:absolute; inset:0; pointer-events:none; background:repeating-linear-gradient(0deg,transparent 0 3px,rgba(47,230,200,.025) 4px); }
    .fabric-head { position:relative; z-index:2; display:flex; justify-content:space-between; gap:18px; align-items:flex-start; padding:16px 18px 0; }
    .fabric-title { font:800 16px "SFMono-Regular",monospace; letter-spacing:.16em; color:var(--accent); text-shadow:0 0 14px rgba(47,230,200,.55); }
    .fabric-totals { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px 20px; }
    .fabric-total { text-align:right; }
    .fabric-total strong { display:block; font:800 19px "SFMono-Regular",monospace; color:var(--text); }
    .fabric-total span { color:var(--muted); font-size:10px; text-transform:uppercase; letter-spacing:.1em; }
    .token-canvas { display:block; width:100%; height:205px; }
    .connection-grid { grid-template-columns:repeat(auto-fit,minmax(330px,1fr)); }
    .connection { position:relative; overflow:hidden; padding:0; background:#080c0d; }
    .connection .connection-head,.connection .connection-stats { position:relative; z-index:2; }
    .connection .connection-head { padding:13px 14px 0; }
    .connection .connection-stats { margin:0; padding:0 14px 12px; }
    .connection .token-canvas { height:125px; }
    .connection-id { color:var(--accent-2); font:700 11px "SFMono-Regular",monospace; letter-spacing:.04em; }
    .topology { position:relative; min-height:calc(100vh - 108px); overflow:hidden; background:#070b0c; border:1px solid rgba(47,230,200,.38); box-shadow:inset 0 0 120px rgba(47,230,200,.055),0 16px 60px rgba(0,0,0,.32); }
    .topology::before { content:""; position:absolute; inset:0; pointer-events:none; background:repeating-linear-gradient(0deg,transparent 0 3px,rgba(47,230,200,.022) 4px); }
    .topology-hud { position:absolute; z-index:3; left:14px; right:14px; top:14px; display:flex; justify-content:space-between; align-items:flex-start; gap:18px; pointer-events:none; }
    .topology-hud-panel { flex:1 1 auto; min-width:0; padding:11px 13px; border:1px solid rgba(47,230,200,.24); background:rgba(7,11,12,.82); box-shadow:0 10px 35px rgba(0,0,0,.24); backdrop-filter:blur(12px); }
    .topology-title-line { display:flex; align-items:center; gap:10px; }
    .topology-hud-right { flex:0 0 auto; display:flex; align-items:flex-start; gap:8px; }
    .topology-metrics { display:flex; align-items:stretch; min-height:46px; border:1px solid rgba(47,230,200,.24); background:rgba(7,11,12,.82); backdrop-filter:blur(12px); pointer-events:auto; }
    .metrics-period { width:auto; min-height:44px; padding:7px 24px 7px 10px; border:0; border-right:1px solid rgba(47,230,200,.18); background:transparent; color:var(--accent); font:700 10px "SFMono-Regular",monospace; }
    .topology-model-filter { min-height:46px; padding:7px 10px; border-color:rgba(47,230,200,.24); background:rgba(7,11,12,.82); color:var(--muted); font:700 10px "SFMono-Regular",monospace; pointer-events:auto; white-space:nowrap; }
    .topology-model-filter[aria-pressed="true"] { color:var(--accent); border-color:rgba(47,230,200,.55); }
    .topology-model-filter:disabled { opacity:.5; cursor:default; }
    .topology-hud .fabric-totals { flex-wrap:nowrap; align-items:center; gap:clamp(10px,1.2vw,20px); padding:6px 11px; }
    .topology-hud .fabric-total { min-width:max-content; }
    .topology-hud .fabric-total strong { font-size:clamp(14px,1.25vw,19px); line-height:1.05; }
    .topology-hud .fabric-total span { font-size:9px; white-space:nowrap; }
    .topology-hud #activity-state { min-height:22px; padding:2px 7px; border-color:rgba(47,230,200,.18); background:rgba(7,11,12,.58); pointer-events:auto; font-size:10px; }
    .topology-canvas { display:block; width:100%; height:calc(100vh - 108px); min-height:640px; cursor:default; touch-action:pan-y; outline:none; }
    .topology-canvas.interaction-focused { cursor:grab; touch-action:none; box-shadow:inset 0 0 0 1px rgba(47,230,200,.45),inset 0 0 80px rgba(47,230,200,.035); }
    .topology-canvas:focus-visible { box-shadow:inset 0 0 0 2px rgba(47,230,200,.72),inset 0 0 80px rgba(47,230,200,.05); }
    .topology-canvas.is-panning { cursor:grabbing; }
    .topology-zoom { position:absolute; z-index:3; right:14px; bottom:14px; display:flex; align-items:center; gap:5px; padding:5px; border:1px solid rgba(47,230,200,.28); background:rgba(7,11,12,.88); backdrop-filter:blur(8px); }
    .topology-zoom button { min-width:30px; min-height:28px; padding:2px 8px; font:700 14px "SFMono-Regular",monospace; }
    .topology-zoom-output { min-width:48px; color:var(--muted); text-align:center; font:700 10px "SFMono-Regular",monospace; }
    .topology-interaction-state { padding:0 7px; color:var(--muted); font:700 9px "SFMono-Regular",monospace; white-space:nowrap; }
    .topology-interaction-state.active { color:var(--accent); }
    .model-inspector { position:absolute; z-index:5; top:92px; right:14px; width:min(360px,calc(100% - 28px)); max-height:calc(100% - 160px); overflow:auto; border:1px solid rgba(47,230,200,.38); background:rgba(10,14,17,.94); box-shadow:0 24px 80px rgba(0,0,0,.52),inset 3px 0 var(--accent); backdrop-filter:blur(18px); transform:translateX(calc(100% + 28px)); opacity:0; pointer-events:none; transition:transform .22s ease,opacity .18s ease; }
    .model-inspector.open { transform:translateX(0); opacity:1; pointer-events:auto; }
    .model-inspector-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; padding:16px; border-bottom:1px solid var(--line); }
    .model-inspector-title { margin-top:5px; font-size:17px; font-weight:800; overflow-wrap:anywhere; }
    .model-inspector-body { padding:16px; display:grid; gap:16px; }
    .model-detail-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .model-detail { min-width:0; padding:10px; border:1px solid rgba(143,180,255,.16); background:rgba(143,180,255,.035); }
    .model-detail span { display:block; color:var(--muted); font-size:10px; text-transform:uppercase; letter-spacing:.08em; }
    .model-detail strong { display:block; margin-top:3px; overflow-wrap:anywhere; }
    .model-inspector-actions { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
    .model-inspector-actions button { min-width:0; }
    .model-inspector-actions button:disabled { opacity:.35; cursor:not-allowed; }
    .operations-dock { border:1px solid var(--line); background:rgba(22,25,30,.92); box-shadow:var(--shadow); }
    .operations-dock > summary { display:flex; align-items:center; justify-content:space-between; gap:18px; padding:13px 16px; cursor:pointer; list-style:none; }
    .operations-dock > summary::-webkit-details-marker { display:none; }
    .operations-dock > summary::after { content:"＋"; color:var(--accent); font:700 16px monospace; }
    .operations-dock[open] > summary::after { content:"−"; }
    .operations-summary { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    .operations-content { padding:0 14px 14px; display:grid; gap:14px; border-top:1px solid var(--line); }
    .operations-content > :first-child { margin-top:14px; }
    .pulse { animation:pulse 1.4s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity:.35; transform:scale(.78); } }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid var(--line);
      background: #11151b;
      min-height: 28px;
      padding: 4px 8px;
      color: var(--muted);
      border-radius: 999px;
      white-space: nowrap;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--muted);
      flex: 0 0 auto;
    }
    .dot.ok { background: var(--ok); }
    .dot.warn { background: var(--warn); }
    .dot.bad { background: var(--bad); }
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      min-width: 760px;
    }
    th, td {
      text-align: left;
      padding: 10px 12px;
      border-bottom: 1px solid var(--line);
      vertical-align: top;
    }
    th {
      color: var(--muted);
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: .02em;
      font-weight: 700;
      background: #141820;
      position: sticky;
      top: 0;
    }
    td {
      color: #dce3ea;
    }
    td code, pre, .mono {
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
    }
    code {
      color: #d9e4ff;
      overflow-wrap: anywhere;
    }
    .muted { color: var(--muted); }
    .accent { color: var(--accent); }
    .warn { color: var(--warn); }
    .bad { color: var(--bad); }
    .ok { color: var(--ok); }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .form-grid .wide { grid-column: 1 / -1; }
    .check-row {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      margin-top: 10px;
      color: var(--muted);
    }
    .check-row label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      text-transform: none;
      letter-spacing: 0;
      font-size: 13px;
    }
    .check-row input {
      width: auto;
      min-height: 0;
    }
    pre {
      margin: 0;
      min-height: 180px;
      max-height: 460px;
      overflow: auto;
      background: #0d1015;
      border: 1px solid var(--line);
      padding: 14px;
      color: #dce3ea;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .split {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 22px;
    }
    .empty {
      padding: 16px;
      color: var(--muted);
      border: 1px dashed var(--line);
      background: rgba(255,255,255,.02);
    }
    @media (max-width: 1040px) {
      header { align-items: flex-start; flex-direction: column; }
      .topline { justify-content: flex-start; }
      .grid.two, .split, .stats, .live-grid { grid-template-columns: 1fr; }
      main { padding: 10px; }
    }
    @media (max-width: 640px) {
      header { padding: 16px; }
      main { padding: 7px; }
      .form-grid { grid-template-columns: 1fr; }
      .band-head { align-items: flex-start; flex-direction: column; }
      .fabric-head { flex-direction:column; }
      .fabric-totals { justify-content:flex-start; }
      .topology { min-height:calc(100vh - 95px); }
      .topology-canvas { height:calc(100vh - 95px); min-height:540px; }
      .topology-hud { left:8px; right:8px; top:8px; }
      .topology-hud-panel { padding:9px 10px; }
      .topology-hud-panel > .muted { display:none; }
      .topology-model-filter { min-height:40px; }
      .topology-metrics { min-height:40px; }
      .metrics-period { min-height:38px; }
      .topology-hud-right .fabric-totals { display:none; }
      .topology-zoom { right:8px; bottom:8px; }
      .model-inspector { top:72px; right:8px; width:calc(100% - 16px); max-height:calc(100% - 128px); }
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <div class="mark">L</div>
      <h1>LLooM</h1>
      <span id="health" class="pill"><span class="dot"></span><span>checking</span></span>
    </div>
    <div class="topline">
      <span id="endpoint" class="pill"></span>
      <label style="display:flex;align-items:center;gap:8px;text-transform:none;margin:0;color:var(--muted);font-size:12px;">
        API key
        <input id="api-key" type="password" placeholder="optional" autocomplete="off"
          style="width:160px;min-height:32px;margin:0;" />
      </label>
      <button id="refresh" class="primary" type="button">Refresh</button>
    </div>
  </header>
  <main>
    <section class="topology" aria-label="Live LLooM connection and model topology">
      <div class="topology-hud">
        <div class="topology-hud-panel"><div class="topology-title-line"><div class="fabric-title">LLooM // LIVE TOPOLOGY</div><span id="activity-state" class="pill"><span class="dot pulse"></span><span>connecting</span></span></div><div class="muted mono">connections → gateway → models · <span id="metrics-scope">this process</span> · select a model for details</div></div>
        <div class="topology-hud-right">
          <button id="topology-view-mode" class="topology-model-filter" type="button" aria-pressed="false" title="Columnar view: fixed local and external model racks with no force layout">VIEW: COLUMNS</button>
          <button id="topology-model-filter" class="topology-model-filter" type="button" aria-pressed="false" title="Show all configured models, including inactive cold models">ALL MODELS</button>
          <div class="topology-metrics"><select id="metrics-period" class="metrics-period" aria-label="Metrics period"><option value="today">TODAY</option><option value="7d">7 DAYS</option><option value="30d">30 DAYS</option><option value="all" selected>ALL TIME</option></select><div class="fabric-totals"><div class="fabric-total"><strong id="fabric-in">0</strong><span>tokens in</span></div><div class="fabric-total"><strong id="fabric-cache">—</strong><span>cache hit</span></div><div class="fabric-total"><strong id="fabric-out">0</strong><span>tokens out</span></div><div class="fabric-total"><strong id="fabric-rate">—</strong><span id="fabric-rate-label">tok/s</span></div><div class="fabric-total"><strong id="fabric-total-rate">—</strong><span>total tok/s</span></div><div class="fabric-total"><strong id="fabric-active">0</strong><span>active</span></div></div></div>
        </div>
      </div>
      <canvas id="topology-canvas" class="topology-canvas" tabindex="0" aria-label="Animated connections flowing through LLooM to configured models. Click to enable pan and wheel zoom; press Escape to release."></canvas>
      <div class="topology-zoom" aria-label="Topology zoom and pan controls"><span id="topology-interaction-state" class="topology-interaction-state">CLICK TO PAN / ZOOM</span><span id="topology-camera-state" class="topology-interaction-state" hidden>AUTO</span><button id="topology-zoom-out" type="button" aria-label="Zoom out">−</button><span id="topology-zoom-output" class="topology-zoom-output">100%</span><button id="topology-zoom-in" type="button" aria-label="Zoom in">+</button><button id="topology-zoom-reset" type="button" aria-label="Reset view">↺</button></div>
      <aside id="model-inspector" class="model-inspector" aria-label="Selected model details" aria-hidden="true">
        <div class="model-inspector-head"><div><div id="model-inspector-state" class="pill"><span class="dot"></span><span>model</span></div><div id="model-inspector-title" class="model-inspector-title">Model</div></div><button id="model-inspector-close" type="button" aria-label="Close model details">×</button></div>
        <div class="model-inspector-body"><div id="model-inspector-details" class="model-detail-grid"></div><div id="model-inspector-tags"></div><div class="model-inspector-actions"><button id="model-start" data-action="start" type="button">Start</button><button id="model-warm" data-action="warmup" class="primary" type="button">Warm</button><button id="model-stop" data-action="stop" class="danger" type="button">Stop</button></div></div>
      </aside>
      <aside id="node-inspector" class="model-inspector" aria-label="Selected node details" aria-hidden="true">
        <div class="model-inspector-head"><div><div id="node-inspector-state" class="pill"><span class="dot"></span><span>node</span></div><div id="node-inspector-title" class="model-inspector-title">Node</div></div><button id="node-inspector-close" type="button" aria-label="Close node details">×</button></div>
        <div class="model-inspector-body"><div id="node-inspector-details" class="model-detail-grid"></div><div id="node-inspector-tags"></div></div>
      </aside>
    </section>

    <details class="operations-dock">
      <summary><div><strong>Operations</strong><div class="muted">Runtime, model, backend, and setup controls</div></div><div class="operations-summary"><span class="pill"><span id="stat-models">-</span>&nbsp;models</span><span class="pill"><span id="stat-runtimes">-</span>&nbsp;runtimes</span><span class="pill"><span class="dot ok"></span><span id="stat-active">-</span>&nbsp;active</span><span class="pill"><span id="stat-queued">-</span>&nbsp;queued</span></div></summary>
      <div class="operations-content">

    <section class="grid two">
      <div class="band">
        <div class="band-head">
          <h2>Runtimes</h2>
          <div class="actions">
            <button id="warm-all" type="button">Warm</button>
          </div>
        </div>
        <div class="band-body table-wrap">
          <table>
            <thead>
              <tr><th>Runtime</th><th>Status</th><th>Concurrency</th><th>Port</th><th></th></tr>
            </thead>
            <tbody id="runtime-rows"></tbody>
          </table>
        </div>
      </div>

      <div class="band">
        <div class="band-head">
          <h2>Library Pick</h2>
          <span id="library-state" class="pill"><span class="dot"></span><span>loading</span></span>
        </div>
        <div class="band-body">
          <div id="library-pick" class="grid"></div>
        </div>
      </div>
    </section>

    <section class="band" id="fleet-band">
      <div class="band-head">
        <h2>Fleet Profiles</h2>
        <span id="fleet-active" class="pill"><span class="dot"></span><span>no profile</span></span>
      </div>
      <div class="band-body">
        <div id="fleet-profiles" class="grid"></div>
        <p class="muted" style="margin-top:10px">One file describes routes and keep-warm per machine. Applying validates the whole target config first, then swaps atomically; local models load on first request.</p>
      </div>
    </section>

    <section class="band">
      <div class="band-head">
        <h2>Models</h2>
        <span id="default-model" class="pill"></span>
      </div>
      <div class="band-body table-wrap">
        <table>
          <thead>
            <tr><th>Model</th><th>Kind</th><th>Context</th><th>Runtime</th><th>Capabilities</th></tr>
          </thead>
          <tbody id="model-rows"></tbody>
        </table>
      </div>
    </section>

    <section class="band">
      <div class="band-head">
        <h2>Backends</h2>
        <span id="backend-state" class="pill"><span class="dot"></span><span>loading</span></span>
      </div>
      <div class="band-body table-wrap">
        <table>
          <thead>
            <tr><th>Backend</th><th>Status</th><th>Commands</th><th>Features</th><th></th></tr>
          </thead>
          <tbody id="backend-rows"></tbody>
        </table>
      </div>
    </section>

    <section class="split">
      <div class="band">
        <div class="band-head"><h2>Onboarding</h2></div>
        <div class="band-body">
          <form id="setup-form" class="form-grid">
            <label>Gateway port<input name="port" inputmode="numeric" placeholder="8100"></label>
            <label>Backend range<input name="backend_port_range" placeholder="8201-8299"></label>
            <label class="wide">Model root<input name="model_root" placeholder="~/.lloom/models"></label>
            <label>Recipe<input name="recipe" placeholder="apple-silicon-qwen36"></label>
            <label>Client<select name="client"><option value="all">all</option><option value="omp">omp</option><option value="opencode">opencode</option><option value="codex">codex</option><option value="claude">claude</option><option value="hermes">hermes</option><option value="zero">zero</option></select></label>
            <div class="wide check-row">
              <label><input type="checkbox" name="start"> start keep-warm</label>
            </div>
            <div class="wide actions">
              <button id="onboard-plan" class="primary" type="button">Onboard</button>
              <button type="submit">Setup Plan</button>
              <button data-apply="onboard" type="button">Apply</button>
            </div>
          </form>
        </div>
      </div>
      <div class="band">
        <div class="band-head"><h2>Add Model</h2></div>
        <div class="band-body">
          <form id="model-form" class="form-grid">
            <label class="wide">Model reference<input name="modelRef" placeholder="hf.co/org/model, qwen3:8b, lmstudio:id, or openai:url#model"></label>
            <label>Backend<input name="backend" placeholder="auto"></label>
            <label>Port<input name="port" inputmode="numeric" placeholder="auto"></label>
            <label>Context<input name="contextWindow" inputmode="numeric" placeholder="32768"></label>
            <label>Model root<input name="modelRoot" placeholder="~/.lloom/models"></label>
            <label>Display name<input name="name" placeholder="optional"></label>
            <label>API key env<input name="apiKeyEnv" placeholder="OPENROUTER_API_KEY"></label>
            <div class="wide check-row">
              <label><input type="checkbox" name="keepWarm"> keep warm</label>
              <label><input type="checkbox" name="setDefault"> default</label>
            </div>
            <div class="wide actions">
              <button class="primary" type="submit">Plan</button>
              <button data-apply="model" type="button">Apply</button>
            </div>
          </form>
        </div>
      </div>
    </section>

    <section class="band">
      <div class="band-head"><h2>Community Feed</h2></div>
      <div class="band-body">
        <form id="community-form" class="form-grid">
          <label class="wide">Host URL<input name="host" placeholder="https://community.example"></label>
          <label>Feed path<input name="recipe_feed_path" placeholder="/v1/recipe-packs/recommended"></label>
          <label>Limit<input name="limit" inputmode="numeric" placeholder="1"></label>
          <div class="wide check-row">
            <label><input type="checkbox" name="require_signature" checked> require signature</label>
          </div>
          <div class="wide actions">
            <button class="primary" type="submit">Plan</button>
            <button data-apply="community" type="button">Import</button>
          </div>
        </form>
      </div>
    </section>

    <section class="band">
      <div class="band-head"><h2>Recipe Pack</h2></div>
      <div class="band-body">
        <form id="pack-form" class="form-grid">
          <label class="wide">Pack source<input name="source" placeholder="https://community.example/v1/recipe-packs/apple-silicon.json or ./pack.json"></label>
          <label>Index path<input name="indexPath" placeholder="recipes/index.json"></label>
          <label>Recipes root<input name="recipesRoot" placeholder="recipes"></label>
          <label>Benchmarks root<input name="benchmarksRoot" placeholder="benchmarks/community"></label>
          <div class="wide check-row">
            <label><input type="checkbox" name="requireSignature"> require signature</label>
          </div>
          <div class="wide actions">
            <button class="primary" type="submit">Plan</button>
            <button data-apply="pack" type="button">Import</button>
          </div>
        </form>
      </div>
    </section>

    <section class="band">
      <div class="band-head">
        <h2>Plan Output</h2>
        <button id="copy-output" type="button">Copy</button>
      </div>
      <div class="band-body">
        <pre id="output">Waiting for data.</pre>
      </div>
    </section>
      </div>
    </details>
  </main>
  <script>
    const state = {
      models: [],
      physicalModels: [],
      backends: [],
      status: null,
      library: null,
      security: null,
      metrics: null,
      metricsPeriod: "all",
      throughput: [],
      flows: new Map(),
      trafficSample: null,
      smoothedRates: new Map(),
      connectionKey: "",
      threadNodes: new Map(),
      modelNodes: new Map(),
      modelLayoutTargetKey: "",
      topologyWorldScale: 1,
      topologyFitZoom: 1,
      topologySceneKey: "",
      // manual is the user's standing zoom multiplier, 1 when they have not set
      // one. target/current are the action camera's aim and its eased position.
      topologyCamera: { manual: 1, current: 1, target: 1, panX: 0, panY: 0, autoFollow: true, userZoom: null, frameKey: "", at: 0 },
      topologyViewMode: "columns",
      actionModelNodes: new Map(),
      topologyPanDrag: null,
      topologyZoomAnchor: null,
      topologyRaisedModelId: null,
      topologyInteractionFocused: false,
      selectedModelId: null,
      selectedNodeId: null,
      showAllTopologyModels: false,
      topologyAgedModelCount: 0,
      topologyCatalogModels: [],
      topologyVisibleModelKey: "",
      topologyView: null,
      topologyHitCards: [],
      topologyHitNodeCards: [],
      output: null,
    };

    // Higher values draw later (on top). Serving stays above idle hot/external cards
    // so overlaps favor live traffic; click temporarily overrides via topologyRaisedModelId.
    const MODEL_CARD_STATE_Z = { cold: 0, failed: 0, unreachable: 0, queued: 1, warming: 1, evicting: 1, hot: 2, external: 2, "external-processing": 3, serving: 3 };
    const TOPOLOGY_COLD_MODEL_TTL_MS = 60 * 60 * 1000;
    const TOPOLOGY_MIN_ZOOM = .18;
    const TOPOLOGY_MAX_ZOOM = 1.5;
    const PROMPT_PULSE_MS = 800;
    function modelCardZ(model) {
      if (state.topologyRaisedModelId && model.id === state.topologyRaisedModelId) return 1000;
      return MODEL_CARD_STATE_Z[model.state] ?? 0;
    }

    const $ = selector => document.querySelector(selector);
    const endpoint = location.origin;
    $("#endpoint").textContent = endpoint;

    function readApiKeyInput() {
      const input = $("#api-key");
      return input && input.value ? input.value.trim() : "";
    }

    function headers() {
      const fromInput = readApiKeyInput();
      if (fromInput) {
        sessionStorage.setItem("lloom_api_key", fromInput);
        return { authorization: "Bearer " + fromInput };
      }
      const token = localStorage.getItem("lloom_api_key") || sessionStorage.getItem("lloom_api_key");
      return token ? { authorization: "Bearer " + token } : {};
    }

    function ensureAdminKeyIfNeeded() {
      if (!state.security?.adminAuthRequired && !state.security?.authRequired) return true;
      if (headers().authorization) return true;
      const input = $("#api-key");
      if (input) {
        input.focus();
        showOutput({
          error: "API key required for admin actions on this host. Enter it in the header field, then retry."
        });
      }
      return false;
    }

    {
      const saved = sessionStorage.getItem("lloom_api_key") || localStorage.getItem("lloom_api_key");
      if (saved && $("#api-key")) $("#api-key").value = saved;
    }

    async function getJson(path) {
      const response = await fetch(path, { headers: headers() });
      const text = await response.text();
      let json = {};
      try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
      if (!response.ok) throw new Error(json.error?.message || response.statusText);
      return json;
    }

    async function postJson(path, body) {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers() },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      let json = {};
      try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
      if (!response.ok) throw new Error(json.error?.message || response.statusText);
      return json;
    }

    function setHealth(ok, label) {
      const root = $("#health");
      root.querySelector(".dot").className = "dot " + (ok ? "ok" : "bad");
      root.querySelector("span:last-child").textContent = label;
    }

    function runtimeClass(runtime) {
      const servingHealthy = runtime.servingHealthy ?? runtime.healthy;
      if (servingHealthy === true) return runtime.controlHealthy === false ? "warn" : "ok";
      if (runtime.status === "starting") return "warn";
      if (runtime.status === "failed") return "bad";
      return "";
    }

    function runtimeBadges(runtime) {
      const badges = [];
      if (runtime.requiredNodes?.length) badges.push("requires " + runtime.requiredNodes.join(", "));
      if (runtime.controlHealthy === false) badges.push("control down");
      if (runtime.availabilityState) badges.push(runtime.availabilityState);
      for (const warning of runtime.optionalWarnings || []) {
        if (warning?.code === "optional_peer_offline") badges.push("optional peer offline");
      }
      return [...new Set(badges)].slice(0, 3)
        .map(value => '<span class="pill">' + escapeHtml(value) + '</span>')
        .join(" ");
    }

    function tags(values) {
      return (values || []).slice(0, 6)
        .map(value => '<span class="pill">' + escapeHtml(value) + '</span>')
        .join(" ");
    }

    function escapeHtml(value) {
      return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[char]));
    }

    function physicalTopologyModels(models) {
      const physical = new Map();
      function add(model, routeId) {
        if (!model?.id) return;
        const existing = physical.get(model.id);
        const routeIds = [...new Set([...(existing?.routeIds || model.routeIds || []), routeId].filter(Boolean))];
        physical.set(model.id, { ...(existing || model), routeIds });
      }
      for (const model of models || []) {
        if (!model?.alias) add(model);
      }
      for (const route of models || []) {
        if (!route?.alias) continue;
        for (const model of route.memberModels || []) add(model, route.id);
      }
      return [...physical.values()];
    }

    function renderModels() {
      const rows = $("#model-rows");
      const models = state.models || [];
      $("#stat-models").textContent = String(models.length);
      $("#default-model").textContent = state.status?.defaults?.chatModel || "no default";
      rows.innerHTML = models.length ? models.map(model =>
        '<tr>' +
          '<td><code>' + escapeHtml(model.id) + '</code><div class="muted">' + escapeHtml(model.alias ? "route · " + (model.aliasMembers || []).join(" → ") : model.name || "") + '</div></td>' +
          '<td>' + escapeHtml(model.kind || "chat") + '</td>' +
          '<td>' + escapeHtml(model.contextWindow || "-") + '</td>' +
          '<td><code>' + escapeHtml(model.runtime || "-") + '</code></td>' +
          '<td>' + tags(model.capabilities || model.tags) + '</td>' +
        '</tr>'
      ).join("") : '<tr><td colspan="5"><div class="empty">No models.</div></td></tr>';
    }

    function closeModelInspector() {
      state.selectedModelId = null;
      state.topologyRaisedModelId = null;
      const inspector = $("#model-inspector");
      inspector.classList.remove("open");
      inspector.setAttribute("aria-hidden", "true");
    }

    function closeNodeInspector() {
      state.selectedNodeId = null;
      const inspector = $("#node-inspector");
      inspector.classList.remove("open");
      inspector.setAttribute("aria-hidden", "true");
    }

    function renderNodeInspector() {
      const inspector = $("#node-inspector");
      const node = state.status?.cluster?.nodes?.[state.selectedNodeId];
      if (!node) {
        if (state.selectedNodeId) closeNodeInspector();
        return;
      }
      const telemetry = node.telemetry || {};
      const profile = node.profile || {};
      const system = node.system || {};
      const gpu = telemetry.gpu || {};
      const activity = liveNodeActivity(node.id);
      const gpuMemory = gpu.memoryTotalMb > 0 ? (gpu.memoryUsedMb / gpu.memoryTotalMb) * 100 : null;
      const hasGpu = nodeHasGpu(node);
      const hasDedicatedGpuMemory = nodeHasDedicatedGpuMemory(node);
      const marker = $("#node-inspector-state");
      marker.querySelector(".dot").className = "dot " + (node.reachable === false ? node.required === false ? "warn" : "bad" : "ok");
      marker.querySelector("span:last-child").textContent = node.reachable === false ? node.required === false ? "optional offline" : "offline" : activity.requests ? activity.requests + " active" : node.local ? "local" : "reachable";
      $("#node-inspector-title").textContent = node.name || node.id;
      const details = [
        ["Node ID", node.id],
        ["Role", node.id === state.status?.cluster?.leaderNode ? "leader" : node.labels?.role || "node"],
        ["Active requests", activity.requests],
        ["Live output", formatRate(activity.outputRate) + " tok/s"],
        ["Platform", [profile.platformId || [system.platform, system.arch].filter(Boolean).join("-"), system.release].filter(Boolean).join(" · ") || "—"],
        ["CPU", telemetry.cpu?.model || profile.cpuBrand || "—"],
        ["CPU load", telemetry.cpu?.utilization == null ? "—" : Math.round(telemetry.cpu.utilization) + "%"],
        ["RAM", telemetry.memory?.totalBytes ? formatBytes(telemetry.memory.usedBytes) + " / " + formatBytes(telemetry.memory.totalBytes) : "—"]
      ];
      if (hasGpu) {
        details.push(
          ["GPU", gpu.devices?.map(device => device.name).filter(Boolean).join(", ") || profile.devices?.filter(device => device.kind === "gpu").map(device => device.name).join(", ") || "—"],
          ["GPU load", gpu.utilization == null ? "—" : Math.round(gpu.utilization) + "%"]
        );
      }
      if (hasDedicatedGpuMemory) {
        details.push(["GPU memory", Math.round(gpuMemory) + "% · " + formatBytes(gpu.memoryUsedMb * 1048576) + " / " + formatBytes(gpu.memoryTotalMb * 1048576)]);
      }
      if (gpu.temperatureC != null || gpu.powerDrawW != null) {
        details.push(["Thermals", (gpu.temperatureC == null ? "—" : Math.round(gpu.temperatureC) + "°C") + " · " + (gpu.powerDrawW == null ? "—" : Math.round(gpu.powerDrawW) + "W")]);
      }
      details.push(
        ["Uptime", system.uptimeSeconds == null ? "—" : Math.floor(system.uptimeSeconds / 3600) + "h"],
        ["Models", Array.isArray(node.models) ? node.models.length : "—"]
      );
      $("#node-inspector-details").innerHTML = details.map(([label, value]) => '<div class="model-detail"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></div>').join("");
      const nodeTags = [...new Set([...(profile.accelerators || []), ...Object.values(node.labels || {})])];
      $("#node-inspector-tags").innerHTML = tags(nodeTags) || '<span class="muted">No accelerator metadata reported</span>';
      inspector.classList.add("open");
      inspector.setAttribute("aria-hidden", "false");
    }

    function openNodeInspector(nodeId) {
      closeModelInspector();
      state.selectedNodeId = nodeId;
      renderNodeInspector();
    }

    function liveNodeActivity(nodeId) {
      const connections = (state.topologyConnections || []).filter(item => item.live && item.node === nodeId);
      return {
        requests: connections.length,
        outputRate: connections.reduce((sum, item) => sum + Number(item.outputRate || 0), 0),
        pending: connections.some(item => item.outputPending)
      };
    }

    function nodeAcceleratorSignals(node) {
      const profile = node?.profile || {};
      return [
        ...(profile.accelerators || []),
        ...(profile.devices || []).flatMap(device => [device.kind, device.vendor, device.backend, device.name, ...(device.accelerators || [])]),
        ...(node?.telemetry?.gpu?.devices || []).flatMap(device => [device.name, device.vendor, device.backend])
      ].filter(Boolean).map(value => String(value).toLowerCase());
    }

    function nodeHasGpu(node) {
      if (node?.telemetry?.gpu) return true;
      if ((node?.profile?.devices || []).some(device => String(device.kind).toLowerCase() === "gpu")) return true;
      return nodeAcceleratorSignals(node).some(value => /(^|[^a-z])(gpu|cuda|metal|gb10|dgx-spark|blackwell)([^a-z]|$)/.test(value));
    }

    function nodeUsesUnifiedMemory(node) {
      const profile = node?.profile || {};
      if (profile.isAppleSilicon) return true;
      if ((profile.memoryDomains || []).some(domain => String(domain.kind).toLowerCase() === "unified")) return true;
      return nodeAcceleratorSignals(node).some(value => /\bgb10\b|\bdgx[ -]spark\b/.test(value));
    }

    function nodeHasDedicatedGpuMemory(node) {
      const gpu = node?.telemetry?.gpu;
      return nodeHasGpu(node)
        && !nodeUsesUnifiedMemory(node)
        && Number(gpu?.memoryTotalMb) > 0
        && Number.isFinite(Number(gpu?.memoryUsedMb));
    }

    // The loom reads host telemetry directly, so it needs the same pressure
    // first lookup the node cards use: raw os.freemem utilization reads ~100%
    // on a healthy macOS host while the pressure figure tracks real headroom.
    function hostResourceRows(host) {
      const telemetry = host || {};
      return [
        ["CPU", telemetry.cpu?.utilization],
        ["RAM", telemetry.memory?.pressureUtilization ?? telemetry.memory?.utilization],
        ["GPU", telemetry.gpu?.utilization]
      ];
    }

    function nodeResourceRows(node) {
      const telemetry = node?.telemetry || {};
      const rows = [
        ["CPU", telemetry.cpu?.utilization],
        ["RAM", telemetry.memory?.pressureUtilization ?? telemetry.memory?.utilization]
      ];
      if (nodeHasGpu(node)) rows.push(["GPU", telemetry.gpu?.utilization]);
      if (nodeHasDedicatedGpuMemory(node)) {
        rows.push(["VRAM", telemetry.gpu.memoryUsedMb / telemetry.gpu.memoryTotalMb * 100]);
      }
      return rows;
    }

    function renderModelInspector() {
      const inspector = $("#model-inspector");
      const model = (state.physicalModels || []).find(item => item.id === state.selectedModelId);
      if (!model) {
        if (state.selectedModelId) closeModelInspector();
        return;
      }
      const topologyModel = (state.topologyModels || []).find(item => item.id === model.id) || {};
      const runtime = model.runtime ? state.status?.runtimeManager?.runtimes?.[model.runtime] : null;
      const modelState = topologyModel.state || (!model.runtime ? "external" : runtime?.status || "cold");
      const marker = $("#model-inspector-state");
      const stateClass = modelState === "serving" || modelState === "hot" || modelState === "external" || modelState === "external-processing" ? "ok" : modelState === "warming" || modelState === "queued" ? "warn" : modelState === "evicting" || modelState === "failed" || modelState === "unreachable" ? "bad" : "";
      marker.querySelector(".dot").className = "dot " + stateClass + (modelState === "serving" ? " pulse" : "");
      marker.querySelector("span:last-child").textContent = modelState === "serving" ? "GPU compute active" : modelState;
      $("#model-inspector-title").textContent = model.name || model.id;
      const observedRuntime = runtime || topologyModel.runtimeStatus || null;
      const details = [
        ["Gateway model", model.id],
        ["Runtime", model.runtime || topologyModel.runtimeIds?.join(", ") || "external"],
        ["Runtime state", observedRuntime?.status || modelState],
        ["Context", model.contextWindow ? formatNumber(model.contextWindow) : "—"],
        ["Concurrency", observedRuntime ? Number(observedRuntime.activeRequests || 0) + " / " + Number(observedRuntime.maxConcurrency || 1) : "managed upstream"],
        ["Queue", observedRuntime ? Number(observedRuntime.queuedRequests || 0) + Number(observedRuntime.admissionQueuedRequests || 0) : "—"],
        ["Input", formatCompact(topologyModel.inputTokens || 0) + " tokens"],
        ["Cache hit", topologyModel.cacheHitRate == null ? "—" : (Number(topologyModel.cacheHitRate) * 100).toFixed(1) + "% (" + formatCompact(Math.round(topologyModel.cachedTokens || 0)) + ")"],
        ["Output", formatCompact(topologyModel.outputTokens || 0) + " tokens"],
        ["Active total throughput", topologyModel.activeTotalRate == null ? "—" : (Number(topologyModel.activeTotalRate) >= 1000 ? formatCompact(Math.round(Number(topologyModel.activeTotalRate))) : formatRate(topologyModel.activeTotalRate)) + " tok/s"],
        ["Aggregate decode", topologyModel.activeDecodeRate == null ? "—" : formatRate(topologyModel.activeDecodeRate) + " tok/s"],
        ["Rolling average (10 requests)", topologyModel.averageRate == null ? "—" : formatRate(topologyModel.averageRate) + " tok/s"],
        ["Last activity", topologyModel.lastActiveAt ? new Date(topologyModel.lastActiveAt).toLocaleString() : "Never"],
        ["Port", observedRuntime?.port || "—"]
      ];
      $("#model-inspector-details").innerHTML = details.map(([label, value]) => '<div class="model-detail"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></div>').join("");
      $("#model-inspector-tags").innerHTML = tags(model.capabilities || model.tags) || '<span class="muted">No declared capabilities</span>';
      for (const button of inspector.querySelectorAll("button[data-action]")) {
        button.dataset.runtime = model.runtime || "";
        button.disabled = !model.runtime;
      }
      inspector.classList.add("open");
      inspector.setAttribute("aria-hidden", "false");
    }

    function openModelInspector(modelId) {
      closeNodeInspector();
      state.selectedModelId = modelId;
      state.topologyRaisedModelId = modelId;
      renderModelInspector();
    }

    function renderTopologyViewMode() {
      const button = $("#topology-view-mode");
      const action = state.topologyViewMode === "action";
      button.setAttribute("aria-pressed", String(action));
      button.textContent = action ? "VIEW: ACTION" : "VIEW: COLUMNS";
      button.title = action
        ? "Action view: the camera follows live models and the cards use weighted force physics"
        : "Columnar view: fixed local and external model racks with no force layout";
    }

    function renderTopologyCameraState() {
      const marker = $("#topology-camera-state");
      const action = state.topologyViewMode === "action";
      marker.hidden = !action;
      if (!action) return;
      marker.textContent = state.topologyCamera.autoFollow ? "AUTO" : "MANUAL";
      marker.classList.toggle("active", Boolean(state.topologyCamera.autoFollow));
    }

    function renderTopologyModelFilter() {
      const button = $("#topology-model-filter");
      const count = state.topologyAgedModelCount || 0;
      const total = state.topologyCatalogModels?.length || 0;
      button.disabled = count === 0;
      button.setAttribute("aria-pressed", String(state.showAllTopologyModels));
      button.setAttribute("aria-label", state.showAllTopologyModels ? "Show live topology only" : "Show all configured models");
      button.title = state.showAllTopologyModels
        ? "Showing all configured models; click to show recent and live models only"
        : "Showing recent and live models; click to show all configured models";
      button.textContent = state.showAllTopologyModels
        ? "ALL " + total
        : count
          ? "ALL +" + count
          : "ALL " + total;
    }

    function applyTopologyModelFilter(models = state.topologyCatalogModels || []) {
      state.topologyAgedModelCount = models.filter(model => model.agedOut).length;
      const visibleModels = state.showAllTopologyModels ? models : models.filter(model => !model.agedOut);
      const visibleModelKey = visibleModels.map(model => model.id).sort().join("|");
      const topologyChanged = visibleModelKey !== state.topologyVisibleModelKey;
      state.topologyVisibleModelKey = visibleModelKey;
      state.topologyModels = visibleModels;
      if (topologyChanged) {
        // A visible-set change still needs fresh layout targets, but a manual
        // action zoom owns the camera until Reset. Refreshing telemetry must
        // not silently hand zoom and pan back to the automatic camera.
        const userOwnedActionCamera = state.topologyViewMode === "action"
          && (Number(state.topologyCamera.userZoom) > 0 || !state.topologyCamera.autoFollow);
        if (userOwnedActionCamera) {
          state.topologySceneKey = "";
          state.modelLayoutTargetKey = "";
          state.topologyCamera.frameKey = "";
        } else fitTopologyCameraToModels();
      }
      if (state.selectedModelId && !state.physicalModels.some(model => model.id === state.selectedModelId)) closeModelInspector();
      renderTopologyModelFilter();
      renderModelInspector();
    }

    function renderRuntimes() {
      const runtimes = state.status?.runtimeManager?.runtimes || {};
      const entries = Object.entries(runtimes);

      $("#stat-runtimes").textContent = String(entries.length);
      $("#stat-active").textContent = String(entries.reduce((sum, [, runtime]) => sum + Number(runtime.activeRequests || 0), 0));
      $("#stat-queued").textContent = String(entries.reduce((sum, [, runtime]) => sum + Number(runtime.queuedRequests || 0) + Number(runtime.admissionQueuedRequests || 0), 0));
      $("#runtime-rows").innerHTML = entries.length ? entries.map(([id, runtime]) =>
        '<tr>' +
          '<td><code>' + escapeHtml(id) + '</code><div class="muted">' + escapeHtml(runtime.command || "") + '</div></td>' +
          '<td><span class="pill"><span class="dot ' + runtimeClass(runtime) + '"></span><span>' + escapeHtml(runtime.status || "idle") + '</span></span>' + runtimeBadges(runtime) + '</td>' +
          '<td>' + escapeHtml(runtime.activeRequests || 0) + ' / ' + escapeHtml(runtime.maxConcurrency || 1) +
            '<div class="muted">queue ' + escapeHtml(Number(runtime.queuedRequests || 0) + Number(runtime.admissionQueuedRequests || 0)) + '</div></td>' +
          '<td>' + escapeHtml(runtime.port || "-") + '</td>' +
          '<td><div class="actions">' +
            '<button data-action="start" data-runtime="' + escapeHtml(id) + '" type="button">Start</button>' +
            '<button data-action="warmup" data-runtime="' + escapeHtml(id) + '" type="button">Warm</button>' +
            '<button data-action="stop" data-runtime="' + escapeHtml(id) + '" class="danger" type="button">Stop</button>' +
          '</div></td>' +
        '</tr>'
      ).join("") : '<tr><td colspan="5"><div class="empty">No runtimes.</div></td></tr>';
    }
    let fleetCache = null;
    async function renderFleetProfiles() {
      try {
        const result = await getJson("/gateway/fleet/profiles");
        fleetCache = result;
      } catch {
        return; // fleet profiles are optional; a missing profiles dir is fine
      }
      const active = $("#fleet-active");
      if (active) {
        active.querySelector("span:last-child").textContent = fleetCache.active || "no profile";
        active.querySelector(".dot").className = "dot " + (fleetCache.active ? "ok" : "");
      }
      const host = $("#fleet-profiles");
      if (!host) return;
      const profiles = fleetCache.profiles || [];
      const cards = profiles.map(profile => {
        if (profile.error) {
          return '<div class="stat"><strong>' + escapeHtml(profile.name) + '</strong><span class="muted">' + escapeHtml(profile.error) + '</span></div>';
        }
        const routeCount = Object.keys(profile.routes || {}).length;
        const warmCount = Object.keys(profile.residency || {}).length;
        const isActive = profile.active === true;
        return '<div class="stat"><strong>' + escapeHtml(profile.name) + (isActive ? ' <span class="pill"><span class="dot ok"></span><span>active</span></span>' : '') + '</strong>' +
          '<span class="muted">' + escapeHtml(profile.description || "") + '</span>' +
          '<div class="muted">' + escapeHtml(String(routeCount)) + ' routes · ' + escapeHtml(String(warmCount)) + ' warm</div>' +
          (isActive ? '' : '<button data-fleet-use="' + escapeHtml(profile.name) + '" type="button" style="margin-top:8px">Apply</button>') +
        '</div>';
      });
      const current = fleetCache.active ? '' : '<button data-fleet-save type="button" style="align-self:start">Save current as profile…</button>';
      host.innerHTML = cards.join("") + current || '<span class="muted">No profiles yet.</span>';
    }

    document.addEventListener("click", async event => {
      const useButton = event.target.closest("[data-fleet-use]");
      if (useButton) {
        const name = useButton.dataset.fleetUse;
        if (!confirm("Apply fleet profile " + name + "? Routes and keep-warm are swapped atomically.")) return;
        try {
          showOutput(await postJson("/gateway/fleet/profiles/" + encodeURIComponent(name) + "?apply=1", { yes: true }));
          await refresh();
        } catch (error) {
          showOutput({ error: error.message });
        }
      }
      if (event.target.closest("[data-fleet-save]")) {
        const name = prompt("Profile name (letters, numbers, dots, dashes):");
        if (!name) return;
        const description = prompt("Description (optional):") ?? "";
        try {
          showOutput(await postJson("/gateway/fleet/profiles/" + encodeURIComponent(name), {
            yes: true, description, overwrite: false
          }));
          await renderFleetProfiles();
        } catch (error) {
          showOutput({ error: error.message });
        }
      }
    });

    function renderBackends() {
      const rows = $("#backend-rows");
      const marker = $("#backend-state");
      const backends = state.backends || [];
      const runnable = backends.filter(backend => backend.runnable).length;
      marker.querySelector(".dot").className = "dot " + (runnable ? "ok" : "warn");
      marker.querySelector("span:last-child").textContent = runnable + " ready / " + backends.length;
      rows.innerHTML = backends.length ? backends.map(backend => {
        const statusClass = backend.runnable ? "ok" : backend.platformSupported ? "warn" : "bad";
        const label = backend.runnable ? "ready" : backend.platformSupported ? "setup" : "unsupported";
        const commands = (backend.commands || []).map(command =>
          escapeHtml(command.command) + (command.available === true ? " ok" : command.available === false ? " missing" : "")
        ).join("<br>");
        return '<tr>' +
          '<td><code>' + escapeHtml(backend.id) + '</code><div class="muted">' + escapeHtml(backend.name || "") + '</div></td>' +
          '<td><span class="pill"><span class="dot ' + statusClass + '"></span><span>' + label + '</span></span></td>' +
          '<td class="mono">' + (commands || "-") + '</td>' +
          '<td>' + tags(backend.features) + '</td>' +
          '<td><div class="actions">' +
            '<button data-backend-action="plan" data-backend="' + escapeHtml(backend.id) + '" type="button">Plan</button>' +
            '<button data-backend-action="install" data-backend="' + escapeHtml(backend.id) + '" type="button">Install</button>' +
          '</div></td>' +
        '</tr>';
      }).join("") : '<tr><td colspan="5"><div class="empty">No backends.</div></td></tr>';
    }

    function renderLibrary() {
      const root = $("#library-pick");
      const marker = $("#library-state");
      const selected = state.library?.selected;
      marker.querySelector(".dot").className = "dot " + (selected ? "ok" : "warn");
      marker.querySelector("span:last-child").textContent = selected ? "selected" : "none";
      if (!selected) {
        root.innerHTML = '<div class="empty">No compatible recipe.</div>';
        return;
      }
      const recipe = (state.library.recipes || []).find(candidate => candidate.id === selected.recipeId);
      const models = (recipe?.models || []).map(model =>
        '<tr><td>' + escapeHtml(model.role) + '</td><td><code>' +
        escapeHtml(model.gatewayModel || model.model) + '</code></td><td>' +
        escapeHtml(model.benchmark?.best?.metrics?.generationTokPerSec || "-") + '</td></tr>'
      ).join("");
      root.innerHTML =
        '<div>' +
          '<div class="muted">Recipe</div>' +
          '<div><strong>' + escapeHtml(selected.name || selected.recipeId) + '</strong></div>' +
        '</div>' +
        '<div class="table-wrap">' +
          '<table>' +
            '<thead><tr><th>Role</th><th>Model</th><th>Tok/s</th></tr></thead>' +
            '<tbody>' + (models || '<tr><td colspan="3">-</td></tr>') + '</tbody>' +
          '</table>' +
        '</div>' +
        '<pre>' + escapeHtml(recipe?.commands?.installApply || selected.reason || "") + '</pre>';
    }

    function formatNumber(value) { return new Intl.NumberFormat().format(Number(value || 0)); }
    function formatRate(value) { return Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 1 }); }
    function formatCompact(value) {
      const number = Number(value || 0);
      if (Math.abs(number) < 1000) return String(Math.trunc(number));
      const unit = [[1e9, "B"], [1e6, "M"], [1e3, "K"]].find(([size]) => Math.abs(number) >= size);
      const scaled = number / unit[0];
      return (scaled >= 100 ? Math.trunc(scaled) : Math.trunc(scaled * 10) / 10) + unit[1];
    }
    function fitCanvasText(ctx, value, maxWidth) {
      const text = String(value || "");
      if (ctx.measureText(text).width <= maxWidth) return text;
      const suffix = "…";
      let low = 0, high = text.length;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (ctx.measureText(text.slice(0, middle) + suffix).width <= maxWidth) low = middle;
        else high = middle - 1;
      }
      return text.slice(0, low) + suffix;
    }
    function formatBytes(value) {
      const bytes = Number(value || 0);
      if (bytes < 1024) return bytes + " B";
      if (bytes < 1048576) return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + " KB";
      if (bytes < 1073741824) return (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0) + " MB";
      if (bytes < 1099511627776) return (bytes / 1073741824).toFixed(bytes < 10737418240 ? 1 : 0) + " GB";
      return (bytes / 1099511627776).toFixed(1) + " TB";
    }
    function shortModel(value) { const parts = String(value || "unknown").split("/"); return parts[parts.length - 1]; }
    function modelFamily(value) {
      const raw = String(value || "model").toLowerCase();
      const knownFamilies = [
        ["deepseek", "deepseek"], ["qwen", "qwen"], ["gemini", "gemini"],
        ["glm", "glm"], ["flux", "flux"], ["llama", "llama"],
        ["mistral", "mistral"], ["nemotron", "nemotron"], ["phi", "phi"],
        ["claude", "claude"], ["grok", "grok"], ["command", "command"],
        ["bge", "bge"], ["e5", "e5"]
      ];
      const known = knownFamilies.find(([token]) => new RegExp("(^|[^a-z0-9])" + token + "(?=[^a-z]|$)").test(raw));
      if (known) return known[1];
      const generic = new Set(["local", "cloud", "external", "openrouter", "ollama", "vllm", "model"]);
      const segments = raw.split("/").filter(Boolean).reverse();
      for (const segment of segments) {
        const candidate = segment.split(/[^a-z0-9]+/).find(token => token && !generic.has(token));
        if (candidate) return candidate;
      }
      return "model";
    }
    function modelPlacementColumn(model) {
      if (model?.placement === "external") return "external";
      if (model?.placement === "local") return "local";
      return (model?.runtimeIds || []).length > 0 ? "local" : "external";
    }
    function compareTopologyModels(left, right) {
      const leftLabel = String(left?.name || left?.id || "");
      const rightLabel = String(right?.name || right?.id || "");
      return leftLabel.localeCompare(rightLabel, undefined, { numeric: true, sensitivity: "base" })
        || String(left?.id || "").localeCompare(String(right?.id || ""));
    }
    function topologyModelColumns(models, availableWidth = 0, availableHeight = Infinity) {
      const byColumn = new Map([["local", []], ["external", []]]);
      for (const model of models || []) byColumn.get(modelPlacementColumn(model)).push(model);
      const groups = ["local", "external"]
        .map(id => ({ id, models: byColumn.get(id).sort(compareTopologyModels), count: 1 }))
        .filter(group => group.models.length > 0);
      const capacity = Math.max(groups.length, Math.floor((availableWidth - 36 + 36) / (220 + 36)));
      const rows = Math.max(1, Math.floor((availableHeight + 18) / (68 + 18)));
      // Give spare horizontal space to the tallest group that still overflows.
      // Choose from viewport dimensions, never the auto-scaled world or traffic.
      for (let used = groups.length; used < capacity; used += 1) {
        const candidate = groups.filter(group => Math.ceil(group.models.length / group.count) > rows)
          .sort((a, b) => Math.ceil(b.models.length / b.count) - Math.ceil(a.models.length / a.count))[0];
        if (!candidate) break;
        candidate.count += 1;
      }
      return groups.flatMap(group => {
        return Array.from({ length: group.count }, (_, index) => ({
          id: index ? group.id + ":" + index : group.id,
          models: group.models.slice(
            Math.floor(index * group.models.length / group.count),
            Math.floor((index + 1) * group.models.length / group.count)
          )
        })).filter(column => column.models.length);
      });
    }
    function hashUnit(seed) {
      const value = Math.sin(seed * 91.733) * 43758.5453;
      return value - Math.floor(value);
    }
    function topologyLeftReserve(clusterNodes) {
      // Room for connection labels, the gateway/node cards, and their links.
      return clusterNodes?.length ? 500 : 410;
    }
    function topologyViewportColumns(models, width, height, clusterNodes = []) {
      const reserve = topologyLeftReserve(clusterNodes);
      let best = topologyModelColumns(models);
      let bestScale = Infinity;
      // Compare the fit of the whole scene. A small compression of ingress can
      // make another model column more readable than shrinking a tall stack.
      for (let count = best.length; count <= models.length && count > 0; count += 1) {
        const columns = topologyModelColumns(models, count * 256, 68);
        const rows = Math.max(0, ...columns.map(column => column.models.length));
        const scale = Math.max(1, (reserve + topologyRackWidth(columns)) / width,
          (214 + rows * 68 + Math.max(0, rows - 1) * 18) / height);
        if (scale < bestScale) { best = columns; bestScale = scale; }
        if (scale === 1 || (reserve + topologyRackWidth(columns)) / width > bestScale) break;
      }
      return best;
    }
    function topologyRackWidth(columns) {
      return columns.length * 220 + Math.max(0, columns.length - 1) * 36 + 36;
    }
    function topologyRequiredWorldScale(models, clusterNodes, viewportWidth, viewportHeight) {
      const columns = topologyViewportColumns(models, viewportWidth, viewportHeight, clusterNodes);
      const columnCount = columns.length;
      const maxColumnModels = Math.max(0, ...columns.map(column => column.models.length));
      const cardW = 220, cardH = 68, gapX = 36, gapY = 18;
      const rackWidth = columnCount * cardW + Math.max(0, columnCount - 1) * gapX + 36;
      const rackHeight = maxColumnModels * cardH + Math.max(0, maxColumnModels - 1) * gapY;
      const modelWidthScale = columnCount
        ? (topologyLeftReserve(clusterNodes) + rackWidth) / Math.max(1, viewportWidth)
        : 1;
      const modelHeightScale = (128 + rackHeight + 86) / Math.max(1, viewportHeight);
      const nodeCardsHeight = (clusterNodes || []).reduce((sum, node) => {
        const resources = nodeResourceRows(node);
        return sum + Math.max(100, 82 + resources.length * 18);
      }, 0);
      const nodeStackHeight = clusterNodes?.length
        ? 78 + nodeCardsHeight + Math.max(0, clusterNodes.length - 1) * 16
        : 340;
      const nodeHeightScale = (nodeStackHeight + 150) / Math.max(1, viewportHeight);
      return Math.max(1, modelWidthScale, modelHeightScale, nodeHeightScale);
    }
    function assignModelColumnTargets(models, field) {
      const columns = field.columns || topologyModelColumns(models, field.right - field.left, field.bottom - field.top);
      const cardW = 220, cardH = 68, gapX = 36, gapY = 18;
      const pitchX = cardW + gapX, pitchY = cardH + gapY;
      const rackWidth = columns.length * cardW + Math.max(0, columns.length - 1) * gapX;
      const startX = (field.left + field.right - rackWidth) / 2 + cardW / 2;
      const targets = new Map();
      const layoutColumns = [];
      columns.forEach((column, columnIndex) => {
        const columnX = startX + columnIndex * pitchX;
        const rackHeight = column.models.length * cardH + Math.max(0, column.models.length - 1) * gapY;
        const rackTop = (field.top + field.bottom - rackHeight) / 2;
        column.models.forEach((model, modelIndex) => {
          // A tiny deterministic horizontal sway keeps the rack from feeling
          // mechanically typeset without sacrificing column readability.
          const seed = [...model.id].reduce((sum, character) => sum + character.charCodeAt(0), modelIndex + 1);
          const sway = column.models.length === 1 ? 0 : (hashUnit(seed * 7) - .5) * 14;
          targets.set(model.id, {
            x: columnX + sway,
            y: rackTop + cardH / 2 + modelIndex * pitchY,
            centerX: columnX,
            centerY: (field.top + field.bottom) / 2
          });
        });
        layoutColumns.push({
          id: column.id,
          x: columnX,
          top: rackTop,
          bottom: rackTop + rackHeight,
          modelIds: column.models.map(model => model.id)
        });
      });
      return { targets, columns: layoutColumns };
    }

    // Optional action view. The loom stays where it is; incoming requests keep
    // threading in from the left and models stay on the right. Activity only
    // decides how far in a model sits: serving models slide in toward the loom,
    // quiet ones drift back out toward the edge and off camera. Force physics
    // keeps the cards apart and the camera frames whatever is live right now.
    // Presentation-only; none of this touches routing or runtime state.
    const ACTION_WORLD_SCALE = 2.35;
    // Recently used cards drift outward on this half-life. Recency affects card
    // motion only; actionServingModels defines the camera's active set.
    const ACTION_ACTIVITY_HALF_LIFE_MS = 150000;
    const ACTION_CARD_HALF_W = 110;
    const ACTION_CARD_HALF_H = 34;
    const ACTION_LOOM_X = .42;
    const ACTION_INNER_GAP = 300;
    const ACTION_OUTER_GAP = 150;
    const ACTION_LANE_MARGIN = 140;
    const ACTION_SLOT_SPREAD = 280;
    const ACTION_CAMERA_PADDING = 90;
    const ACTION_ZOOM_MIN = .18;
    const ACTION_ZOOM_MAX = 1.5;
    // Zoom inertia. A widened active set is a real reason to pull back, but it
    // walks there over seconds at a bounded rate instead of snapping, so arriving
    // work never throws the camera. Pulling in is quicker than falling back.
    const ACTION_ZOOM_IN_TC = 1.7;
    const ACTION_ZOOM_OUT_TC = 2.6;
    const ACTION_ZOOM_IN_SPEED = .5;
    const ACTION_ZOOM_OUT_SPEED = .34;
    const ACTION_ZOOM_EASE_FLOOR = .12;
    const ACTION_ZOOM_SETTLE = .004;
    // A fresh aim within this fraction of the one already in place is not worth
    // a move, so requests arriving and finishing do not make the camera hunt.
    const ACTION_ZOOM_DEADZONE = .05;
    // The camera never frames less than this, so a single client does not zoom
    // the loom off the edge of the screen to fill it with one card.
    const ACTION_FRAME_MIN_W = 840;
    const ACTION_FRAME_MIN_H = 520;
    // Panning is the part that has to be quick, so active work moves into view
    // while the zoom behind it holds still.
    const ACTION_PAN_EASE = .18;

    // 0 means "parked at the edge and out of frame", 1 means "this is the
    // action". Serving dominates; otherwise a model fades with a half-life
    // measured from its last request, so recently used models stay in and quiet
    // ones leave.
    function modelActivityWeight(model, nowMs) {
      if (model?.state === "serving" || model?.state === "external-processing") return 1;
      if (model?.state === "warming" || model?.state === "queued") return .9;
      const liveRate = Math.max(0, Number(model?.liveRate || 0));
      if (liveRate > .05) return Math.min(1, .8 + Math.sqrt(liveRate) / 60);
      const lastActiveMs = Date.parse(model?.lastActiveAt || "");
      const recency = Number.isFinite(lastActiveMs)
        ? Math.exp(-Math.max(0, nowMs - lastActiveMs) / ACTION_ACTIVITY_HALF_LIFE_MS)
        : 0;
      const floor = model?.state === "hot" || model?.state === "external" ? .22
        : model?.state === "failed" || model?.state === "unreachable" ? .1
          : .05;
      return Math.max(floor, recency);
    }

    // Strict serving predicate: a model is in the camera's active set exactly
    // while it is serving live traffic or externally processing. It is
    // deliberately not derived from actionWeight, because the weight also
    // carries recency: a model that finished a request keeps a decaying weight
    // for minutes, and letting that weight seat it in the frame is what used to
    // drag the zoom back out after the work stopped.
    function actionServingModels(models) {
      return (models || []).filter(model => model?.state === "serving" || model?.state === "external-processing");
    }

    // The loom is a fixed landmark: requests flow in from its left and models
    // live to its right, so it never drifts across the world.
    function actionLoomAnchor(field) {
      return { x: field.left + (field.right - field.left) * ACTION_LOOM_X, y: (field.top + field.bottom) / 2 };
    }

    // The band live cards use: it starts one gap right of the loom, which is as
    // close as an active card is ever allowed to sit, and stops short of the
    // world edge that quiet models drift out to.
    function actionLiveLane(field) {
      const anchor = actionLoomAnchor(field);
      return { left: anchor.x + ACTION_INNER_GAP, right: field.right - ACTION_OUTER_GAP };
    }

    // A stable hash coordinate in [-1, 1] for a model.
    function actionModelSeed(model, salt) {
      const seed = [...String(model?.id || "model")].reduce((sum, character) => sum + character.charCodeAt(0), 1);
      return hashUnit(seed * salt) * 2 - 1;
    }

    // Where the active cluster packs. It is a loose grid just right of the loom,
    // sized from the loom outward, so however many models are serving they stay
    // inside a block the camera can hold at full zoom. The grid leaves a clear
    // card-and-a-half between rows so the physics pass separates neighbours in
    // whichever axis has room rather than stacking two cards in one cell.
    function actionCenterBlock(field, anchor, count, index, model) {
      const cards = Math.max(1, count);
      const columns = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(cards))));
      const rows = Math.max(1, Math.ceil(cards / columns));
      const centerX = anchor.x + ACTION_INNER_GAP * .72 + ACTION_CARD_HALF_W + (columns - 1) * ACTION_CARD_HALF_W;
      const centerY = anchor.y;
      const column = index % columns;
      const row = Math.min(rows - 1, Math.floor(index / columns));
      return {
        x: centerX + (column - (columns - 1) / 2) * ACTION_CARD_HALF_W * 2.05 + actionModelSeed(model, 13) * 16,
        y: centerY + (row - (rows - 1) / 2) * ACTION_CARD_HALF_H * 2.7 + actionModelSeed(model, 17) * 14
      };
    }

    // Where a model wants to sit. An active card seeks the middle of the frame,
    // holding a cell of the active block; as it goes quiet it drifts back out to
    // a stable outer lane. The block is the same for every live model, so a
    // serving cluster stays compact instead of fanning out to wherever activity
    // happened to place it, and the camera can stay zoomed in on it.
    function actionModelSlot(model, field, anchor, center = null) {
      const serving = model?.state === "serving" || model?.state === "external-processing";
      const lane = actionLiveLane(field);
      const laneSpread = Math.max(0, (field.bottom - field.top) / 2 - ACTION_LANE_MARGIN);
      const outerX = lane.right + ACTION_CARD_HALF_W + actionModelSeed(model, 23) * ACTION_SLOT_SPREAD;
      const outerY = anchor.y + actionModelSeed(model, 7) * laneSpread;
      const seek = serving ? 1 : 0;
      const targetX = center ? center.x : lane.left;
      const targetY = center ? center.y : anchor.y;
      const x = outerX + (targetX - outerX) * seek;
      const y = outerY + (targetY - outerY) * seek + actionModelSeed(model, 11) * 5;
      return {
        x: Math.max(field.left + ACTION_CARD_HALF_W, Math.min(field.right - ACTION_CARD_HALF_W, x)),
        y: Math.max(field.top + ACTION_CARD_HALF_H, Math.min(field.bottom - ACTION_CARD_HALF_H, y))
      };
    }

    function updateActionModelLayout(models, field, steps = 1, settleServing = false) {
      const list = models || [];
      const anchor = actionLoomAnchor(field);
      const activeIds = new Set(list.map(model => model.id));
      for (const id of state.actionModelNodes.keys()) if (!activeIds.has(id)) state.actionModelNodes.delete(id);
      // Active cards pack into one block whose size follows how many of them
      // there are, so the camera keeps framing a cluster rather than a crowd.
      // The block seats exactly the models that are serving right now, and it is
      // ordered by id so metric ordering alone cannot rearrange the cells.
      const live = actionServingModels(list).slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
      const centers = new Map(live.map((model, index) => [model.id, actionCenterBlock(field, anchor, live.length, index, model)]));
      const slots = new Map(list.map(model => [model.id, actionModelSlot(model, field, anchor, centers.get(model.id) || null)]));
      for (const model of list) {
        const serving = centers.has(model.id);
        const node = state.actionModelNodes.get(model.id);
        const slot = slots.get(model.id);
        if (!node || (serving && (!node.serving || settleServing))) {
          state.actionModelNodes.set(model.id, { x: slot.x, y: slot.y, vx: 0, vy: 0, serving });
        } else node.serving = serving;
      }
      for (let step = 0; step < steps; step++) {
        for (const model of list) {
          const node = state.actionModelNodes.get(model.id);
          const slot = slots.get(model.id);
          const weight = Math.max(0, Math.min(1, Number(model.actionWeight || 0)));
          // Serving models answer quickly; quiet ones are allowed to drift.
          const spring = .0022 + .0030 * weight;
          node.vx += (slot.x - node.x) * spring;
          node.vy += (slot.y - node.y) * spring;
        }
        const nodes = list.map(model => state.actionModelNodes.get(model.id));
        for (let left = 0; left < nodes.length; left++) for (let right = left + 1; right < nodes.length; right++) {
          const a = nodes[left], b = nodes[right];
          const dx = b.x - a.x, dy = b.y - a.y;
          const boxWidth = ACTION_CARD_HALF_W * 2 + 12, boxHeight = ACTION_CARD_HALF_H * 2 + 14;
          const xOverlap = boxWidth - Math.abs(dx), yOverlap = boxHeight - Math.abs(dy);
          if (xOverlap > 0 && yOverlap > 0) {
            const horizontal = xOverlap / boxWidth, vertical = yOverlap / boxHeight;
            // Separation has to outmuscle the spring at equilibrium, or packed
            // cards settle into a permanent overlap.
            if (horizontal < vertical) {
              const force = .9 + horizontal * 1.8;
              const direction = Math.sign(dx || hashUnit(left + right) - .5) || 1;
              a.vx -= direction * force; b.vx += direction * force;
            } else {
              const force = .9 + vertical * 1.8;
              const direction = Math.sign(dy || hashUnit(left * 3 + right) - .5) || 1;
              a.vy -= direction * force; b.vy += direction * force;
            }
          }
        }
        for (const model of list) {
          const node = state.actionModelNodes.get(model.id);
          if (node.x < field.left + ACTION_CARD_HALF_W) node.vx += (field.left + ACTION_CARD_HALF_W - node.x) * .05;
          if (node.x > field.right - ACTION_CARD_HALF_W) node.vx -= (node.x - field.right + ACTION_CARD_HALF_W) * .05;
          if (node.y < field.top + ACTION_CARD_HALF_H) node.vy += (field.top + ACTION_CARD_HALF_H - node.y) * .05;
          if (node.y > field.bottom - ACTION_CARD_HALF_H) node.vy -= (node.y - field.bottom + ACTION_CARD_HALF_H) * .05;
          node.vx *= .88; node.vy *= .88;
          node.x += node.vx; node.y += node.vy;
          node.x = Math.max(field.left + ACTION_CARD_HALF_W, Math.min(field.right - ACTION_CARD_HALF_W, node.x));
          node.y = Math.max(field.top + ACTION_CARD_HALF_H, Math.min(field.bottom - ACTION_CARD_HALF_H, node.y));
        }
      }
      return { anchor, slots };
    }

    function actionBoundsOf(boxes) {
      if (!boxes.length) return null;
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const box of boxes) {
        left = Math.min(left, box.left); right = Math.max(right, box.right);
        top = Math.min(top, box.top); bottom = Math.max(bottom, box.bottom);
      }
      return {
        centerX: (left + right) / 2,
        centerY: (top + bottom) / 2,
        width: Math.max(1, right - left),
        height: Math.max(1, bottom - top)
      };
    }

    // What the camera is zoomed into: every model that is serving
    // traffic and every request thread those calls are running. Inactive models
    // are deliberately not part of it - they are expected to sit out of shot, so
    // their drift can never pull the camera back. The frame is measured from
    // where the active cards are *going* rather than where they are, so a card
    // still flying home cannot stretch it on the way.
    function actionCameraFrame(models, loomBox, threads, slots) {
      const boxes = [];
      const live = actionServingModels(models);
      for (const model of live) {
        const slot = slots?.get(model.id);
        if (!slot) continue;
        boxes.push({
          left: slot.x - ACTION_CARD_HALF_W,
          right: slot.x + ACTION_CARD_HALF_W,
          top: slot.y - ACTION_CARD_HALF_H,
          bottom: slot.y + ACTION_CARD_HALF_H
        });
      }
      for (const thread of threads || []) {
        boxes.push({
          left: thread.x - 8,
          right: thread.x + 10 + (thread.labelWidth || 170),
          top: thread.y - 20,
          bottom: thread.y + 18
        });
      }
      if (!boxes.length) {
        // With no active work, keep the loom and its near field in view.
        boxes.push(loomBox, {
          left: loomBox.right,
          right: loomBox.right + ACTION_INNER_GAP,
          top: loomBox.top,
          bottom: loomBox.bottom
        });
      }
      const bounds = actionBoundsOf(boxes);
      // Keep a small working area around active cards. Inactive machine cards
      // do not enlarge it; the rest of the topology may remain out of shot.
      const centerX = bounds.centerX;
      const width = Math.max(bounds.width, ACTION_FRAME_MIN_W);
      const height = Math.max(bounds.height, ACTION_FRAME_MIN_H);
      return { centerX, centerY: bounds.centerY, width, height };
    }

    function actionCameraZoom(bounds, viewportWidth, viewportHeight) {
      const usableWidth = Math.max(1, viewportWidth - ACTION_CAMERA_PADDING * 2);
      const usableHeight = Math.max(1, viewportHeight - ACTION_CAMERA_PADDING * 2);
      const fit = Math.min(usableWidth / Math.max(1, bounds.width), usableHeight / Math.max(1, bounds.height));
      return Math.max(ACTION_ZOOM_MIN, Math.min(ACTION_ZOOM_MAX, fit));
    }

    // The zoom that holds the active frame. Until the user takes the zoom over by
    // hand this is simply the fit, recomputed from the active set; the easing in
    // trackActionZoom is what keeps that from being jumpy. A fresh aim within the
    // deadzone of the last one is not worth a move.
    function actionCameraFollowsFrame(bounds, viewportWidth, viewportHeight) {
      const camera = state.topologyCamera;
      const fit = actionCameraZoom(bounds, viewportWidth, viewportHeight);
      const key = [
        actionServingModels(state.topologyModels).map(model => model.id).sort().join("|"),
        viewportWidth, viewportHeight
      ].join("@");
      // A changed viewport or a wait that now includes more clients than the
      // camera can show is not held behind the deadzone.
      const fresh = camera.frameKey !== key || !camera.target;
      const held = fresh ? fit : camera.target;
      const settled = Math.abs(fit - held) / Math.max(held, fit);
      const clips = bounds.width * held > viewportWidth - 24 || bounds.height * held > viewportHeight - 24;
      camera.frameKey = key;
      return { zoom: !clips && settled < ACTION_ZOOM_DEADZONE ? held : fit };
    }

    // Zoom moves toward its aim at a bounded rate with different time constants
    // for the two directions, so new work nudges the camera instead of throwing
    // it. Reduced motion and the first action frame land in one step.
    function trackActionZoom(target, settle) {
      const camera = state.topologyCamera;
      const current = Math.max(ACTION_ZOOM_MIN, Math.min(ACTION_ZOOM_MAX, Number(camera.current) || target));
      camera.target = target;
      const delta = target - current;
      if (settle || Math.abs(delta) < ACTION_ZOOM_SETTLE) return (camera.current = target);
      const now = performance.now();
      const elapsed = Math.max(.001, Math.min(.1, (now - (camera.at || now)) / 1000));
      camera.at = now;
      const easing = Math.max(Math.abs(delta) / (delta > 0 ? ACTION_ZOOM_IN_TC : ACTION_ZOOM_OUT_TC), ACTION_ZOOM_EASE_FLOOR);
      const step = Math.min(Math.abs(delta), easing * elapsed, (delta > 0 ? ACTION_ZOOM_IN_SPEED : ACTION_ZOOM_OUT_SPEED) * elapsed);
      return (camera.current = current + Math.sign(delta) * step);
    }

    function smoothRate(key, target, now) {
      const desired = Math.max(0, Number(target || 0));
      let sample = state.smoothedRates.get(key);
      if (!sample) {
        sample = { value: desired, at: now };
        state.smoothedRates.set(key, sample);
        return sample.value;
      }
      const elapsed = Math.max(0, Math.min(500, now - sample.at));
      const timeConstant = desired > sample.value ? 550 : 1100;
      sample.value += (desired - sample.value) * (1 - Math.exp(-elapsed / timeConstant));
      if (Math.abs(desired - sample.value) < .05) sample.value = desired;
      sample.at = now;
      return sample.value;
    }

    function promptPulseIntensity(tokens, pulseAt, now) {
      if (!Number.isFinite(pulseAt)) return 0;
      const elapsed = Math.max(0, now - pulseAt);
      if (elapsed >= PROMPT_PULSE_MS) return 0;
      const volume = Math.max(0, Number(tokens || 0));
      const envelope = Math.sin((elapsed / PROMPT_PULSE_MS) * Math.PI);
      return Math.min(180, 12 + Math.sqrt(volume) * .8) * envelope;
    }

    function visiblePromptTokens(tokens, pulseAt, now) {
      return Number.isFinite(pulseAt) && now - pulseAt < PROMPT_PULSE_MS
        ? Math.max(0, Number(tokens || 0))
        : 0;
    }

    function pointOnPath(from, via, to, progress) {
      if (progress < .5) {
        const t = progress * 2;
        return { x: from.x + (via.x - from.x) * t, y: from.y + (via.y - from.y) * t };
      }
      const t = (progress - .5) * 2;
      return { x: via.x + (to.x - via.x) * t, y: via.y + (to.y - via.y) * t };
    }

    function pointOnPolyline(points, progress) {
      const segment = Math.min(points.length - 2, Math.floor(progress * (points.length - 1)));
      const t = progress * (points.length - 1) - segment;
      return { x: points[segment].x + (points[segment + 1].x - points[segment].x) * t, y: points[segment].y + (points[segment + 1].y - points[segment].y) * t };
    }

    function pointOnCurve(from, control, to, progress) {
      const inverse = 1 - progress;
      return { x: inverse * inverse * from.x + 2 * inverse * progress * control.x + progress * progress * to.x, y: inverse * inverse * from.y + 2 * inverse * progress * control.y + progress * progress * to.y };
    }

    function pointOnCubicCurve(from, controlOne, controlTwo, to, progress) {
      const inverse = 1 - progress;
      return {
        x: inverse ** 3 * from.x + 3 * inverse * inverse * progress * controlOne.x + 3 * inverse * progress * progress * controlTwo.x + progress ** 3 * to.x,
        y: inverse ** 3 * from.y + 3 * inverse * inverse * progress * controlOne.y + 3 * inverse * progress * progress * controlTwo.y + progress ** 3 * to.y
      };
    }

    function updateThreadLayout(connections, field, actionMode = false, settleLive = false) {
      const activeIds = new Set(connections.map(item => item.id));
      for (const id of state.threadNodes.keys()) if (!activeIds.has(id)) {
        state.threadNodes.delete(id);
        state.smoothedRates.delete("connection:" + id + ":in");
        state.smoothedRates.delete("connection:" + id + ":out");
      }
      const centerY = (field.top + field.bottom) / 2;
      const liveRows = new Map(connections.filter(item => item.live).map((item, index, live) => [item.id, Math.max(field.top + 20, Math.min(field.bottom - 20, centerY + (index - (live.length - 1) / 2) * 52))]));
      connections.forEach((connection, index) => {
        const seed = Number(String(connection.id).replace(/\D/g, "")) || index + 1;
        let node = state.threadNodes.get(connection.id);
        const arriving = !node || (connection.live && !node.live);
        if (!node) {
          node = { x: field.left + hashUnit(seed * 3) * (field.right - field.left), y: field.top + hashUnit(seed * 11) * (field.bottom - field.top), vx: 0, vy: 0 };
          state.threadNodes.set(connection.id, node);
        }
        node.labelWidth = connection.labelWidth || 170;
        const right = Math.max(field.left, field.right - node.labelWidth - 10);
        // A live request seeks the loom, where its call is being served, instead
        // of drifting in the middle of the approach lane. That keeps the active
        // requests and the models they are calling inside one compact frame, so
        // the action camera can stay zoomed in on them. Idle rows keep the far
        // half of the lane and never pull on the camera.
        const target = actionMode ? connection.live
          ? { x: Math.max(field.left, (field.left + right) / 2 + (right - Math.max(field.left, (field.left + right) / 2)) * .72), y: liveRows.get(connection.id) }
          : { x: field.left + (right - field.left) * .38, y: centerY }
          : { x: (field.left + right) / 2, y: centerY };
        if (actionMode && connection.live && (arriving || settleLive)) {
          node.x = target.x;
          node.y = target.y;
          node.vx = 0; node.vy = 0;
        }
        node.live = Boolean(connection.live);
        const spring = actionMode && connection.live ? .034 : .0012;
        node.vx += (target.x - node.x) * spring;
        node.vy += (target.y - node.y) * spring;
      });
      const nodes = connections.map(item => state.threadNodes.get(item.id));
      for (let left = 0; left < nodes.length; left++) for (let right = left + 1; right < nodes.length; right++) {
        const a = nodes[left], b = nodes[right], dx = b.x - a.x, dy = b.y - a.y;
        const distanceSquared = Math.max(100, dx * dx + dy * dy), distance = Math.sqrt(distanceSquared);
        if (distance < 280) {
          const charge = 2200 / distanceSquared;
          a.vx -= dx / distance * charge; a.vy -= dy / distance * charge;
          b.vx += dx / distance * charge; b.vy += dy / distance * charge;
        }
        const xOverlap = Math.min(a.x + 10 + a.labelWidth, b.x + 10 + b.labelWidth) - Math.max(a.x - 6, b.x - 6), yOverlap = 40 - Math.abs(dy);
        if (xOverlap > 0 && yOverlap > 0) {
          const force = .35 + 1.2 * Math.max(xOverlap / 170, yOverlap / 40);
          const angle = Math.atan2(dy || .1, dx || .1);
          a.vx -= Math.cos(angle) * force; a.vy -= Math.sin(angle) * force;
          b.vx += Math.cos(angle) * force; b.vy += Math.sin(angle) * force;
        }
      }
      for (const node of nodes) {
        const margin = 38;
        if (node.x < field.left + margin) node.vx += (field.left + margin - node.x) * .018;
        const right = Math.max(field.left, field.right - node.labelWidth - 10);
        if (node.x > right - margin) node.vx -= (node.x - right + margin) * .018;
        if (node.y < field.top + margin) node.vy += (field.top + margin - node.y) * .018;
        if (node.y > field.bottom - margin) node.vy -= (node.y - field.bottom + margin) * .018;
        node.vx *= .86; node.vy *= .86; node.x += node.vx; node.y += node.vy;
        // Resolve the full label against the central column on every frame,
        // including the first frame after resize or a change in statistics.
        if (node.x > right) { node.x = right; node.vx = Math.min(0, node.vx); }
        node.x = Math.max(field.left, node.x); node.y = Math.max(field.top, Math.min(field.bottom, node.y));
      }
    }

    function updateModelLayout(models, field) {
      const activeIds = new Set(models.map(model => model.id));
      for (const id of state.modelNodes.keys()) if (!activeIds.has(id)) {
        state.modelNodes.delete(id);
        state.smoothedRates.delete("model:" + id + ":in");
        state.smoothedRates.delete("model:" + id + ":out");
      }
      const layoutKey = models.map(model => [model.id, modelPlacementColumn(model), model.name || ""].join(":")).sort().join("|")
        + "@" + [field.left, field.right, field.top, field.bottom].join(":")
        + "@" + (field.columns || []).map(column => column.id + ":" + column.models.length).join("|");
      if (layoutKey === state.modelLayoutTargetKey) return;
      const { targets } = assignModelColumnTargets(models, field);
      // A responsive reflow is atomic: old coordinates must never be drawn in
      // a newly sized world. Traffic animation remains independent of layout.
      for (const [id, slot] of targets) state.modelNodes.set(id, { x: slot.x, y: slot.y });
      state.modelLayoutTargetKey = layoutKey;
    }

    function drawTopology(now, reducedMotion = false) {
      const canvas = $("#topology-canvas");
      if (!canvas || !canvas.isConnected) return;
      const viewportWidth = Math.max(1, canvas.clientWidth), viewportHeight = Math.max(1, canvas.clientHeight);
      const pixelRatio = Math.max(1, Math.min(3, Number(window.devicePixelRatio) || 1));
      if (canvas.width !== Math.round(viewportWidth * pixelRatio) || canvas.height !== Math.round(viewportHeight * pixelRatio)) { canvas.width = Math.round(viewportWidth * pixelRatio); canvas.height = Math.round(viewportHeight * pixelRatio); }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.clearRect(0, 0, viewportWidth, viewportHeight);
      const models = state.topologyModels || [];
      const clusterNodes = state.status?.cluster?.enabled ? Object.values(state.status?.cluster?.nodes || {}) : [];
      const actionMode = state.topologyViewMode === "action";
      const modelColumns = actionMode ? [] : topologyViewportColumns(models, viewportWidth, viewportHeight, clusterNodes);
      // Keep the model rack anchored. Traffic comes and goes constantly and
      // must not resize the world or make settled model cards jitter. The
      // action view instead owns a fixed, larger world so quiet models can
      // drift well outside the camera frame.
      const targetWorldScale = actionMode
        ? ACTION_WORLD_SCALE
        : topologyRequiredWorldScale(models, clusterNodes, viewportWidth, viewportHeight);
      const actionServingKey = actionMode
        ? actionServingModels(models).map(model => model.id).sort().join("|")
        : "";
      const sceneKey = [state.topologyViewMode, viewportWidth, viewportHeight, targetWorldScale, actionServingKey, ...modelColumns.map(column => column.id + ":" + column.models.length)].join("|");
      const reflow = sceneKey !== state.topologySceneKey;
      state.topologySceneKey = sceneKey;
      state.topologyWorldScale = targetWorldScale;
      // Content density owns the logical world size. The camera only chooses
      // how much of that stable world is visible and never changes its bounds.
      const width = viewportWidth * state.topologyWorldScale, height = viewportHeight * state.topologyWorldScale;
      // Content density owns the logical world size. The camera only chooses
      // how much of that stable world is visible and never changes its bounds.
      const modelField = actionMode
        ? { left: 30, right: width - 30, top: 30, bottom: height - 30, columns: [] }
        : { left: width - topologyRackWidth(modelColumns), right: width - 18, top: 128, bottom: height - 86, columns: modelColumns };
      const clusterEnabled = clusterNodes.length > 0;
      const nodeCardWidth = clusterEnabled ? 184 : 140;
      const nodeCardGap = clusterEnabled ? 16 : 0;
      const clusterHeaderHeight = clusterEnabled ? 78 : 0;
      const nodeCards = clusterNodes.map(node => {
        const resources = nodeResourceRows(node);
        return { node, resources, height: Math.max(100, 82 + resources.length * 18) };
      });
      const clusterStackHeight = clusterEnabled
        ? clusterHeaderHeight + nodeCards.reduce((sum, card) => sum + card.height, 0) + Math.max(0, nodeCards.length - 1) * nodeCardGap
        : 340;
      // Racks set the zoom in the columnar view. The action view instead holds the
      // active set: everything that is serving plus the requests it is running.
      // The action view pins the loom as a landmark and lets activity decide how
      // far in each model sits. The columnar view derives it from the rack.
      const center = actionMode ? actionLoomAnchor(modelField) : { x: modelField.left - (clusterEnabled ? 128 : 105), y: height * .53 };
      const clusterStackTop = center.y - clusterStackHeight / 2;
      const gate = clusterEnabled
        ? { left: center.x - nodeCardWidth / 2, right: center.x + nodeCardWidth / 2, top: clusterStackTop, bottom: clusterStackTop + clusterStackHeight }
        : { left: center.x - 82, right: center.x + 82, top: center.y - 170, bottom: center.y + 170 };
      const activeSlots = actionMode
        ? updateActionModelLayout(models, modelField, reducedMotion ? 40 : 1, reflow || reducedMotion).slots
        : null;
      // Request labels and thread positions are resolved before the camera so a
      // live call is inside the frame on the same frame it appears in.
      const connections = state.topologyConnections || [];
      const orderedConnections = connections.slice().sort((a, b) => {
        const aSeed = Number(String(a.id).replace(/\D/g, "")) || 1;
        const bSeed = Number(String(b.id).replace(/\D/g, "")) || 1;
        return hashUnit(aSeed * 29) - hashUnit(bSeed * 29);
      });
      const threadField = { left: 24, right: gate.left - 24, top: 112, bottom: height - 45 };
      ctx.font = '12px system-ui,sans-serif';
      ctx.textAlign = "left";
      const connectionLabels = new Map(orderedConnections.map(connection => {
        const outputRate = smoothRate("connection:" + connection.id + ":out", connection.outputRate, now);
        const connectionRate = outputRate > .05 ? formatRate(outputRate) + " ~tok/s" : formatRate(connection.averageRate) + " avg tok/s";
        const liveStats = connection.outputPending ? " · awaiting JSON" : " · " + connectionRate;
        const maxWidth = Math.max(0, threadField.right - threadField.left - 10);
        const title = fitCanvasText(ctx, connection.caller ? connection.caller + " · " + connection.id : connection.id, maxWidth);
        const detail = fitCanvasText(ctx, (connection.inputEstimated ? "~" : "") + formatNumber(connection.inputTokens) + " in · " + formatNumber(connection.outputTokens) + " out" + liveStats, maxWidth);
        return [connection.id, { title, detail, width: Math.max(ctx.measureText(title).width, ctx.measureText(detail).width) }];
      }));
      updateThreadLayout(
        orderedConnections.map(connection => ({ ...connection, labelWidth: connectionLabels.get(connection.id).width })),
        threadField,
        actionMode,
        reflow || reducedMotion
      );
      const liveThreads = orderedConnections
        .filter(connection => connection.live)
        .map(connection => {
          const node = state.threadNodes.get(connection.id);
          return node ? { x: node.x, y: node.y, labelWidth: connectionLabels.get(connection.id).width } : null;
        })
        .filter(Boolean);
      // The pan follows that cluster; the zoom answers it too, slowly, unless the
      // user set the zoom themselves, in which case it is simply not touched.
      const actionBounds = actionMode ? actionCameraFrame(models, gate, liveThreads, activeSlots) : null;
      let targetZoom;
      if (actionMode) {
        const frame = actionCameraFollowsFrame(actionBounds, viewportWidth, viewportHeight);
        state.topologyFitZoom = frame.zoom;
        const userZoom = Number(state.topologyCamera.userZoom) || 0;
        // A manual zoom means no autozoom at all until the reset control clears
        // it: the camera keeps the user's zoom through anything the live set does.
        targetZoom = Math.max(TOPOLOGY_MIN_ZOOM, Math.min(TOPOLOGY_MAX_ZOOM, userZoom > 0 ? userZoom : frame.zoom));
      } else {
        targetZoom = Math.max(TOPOLOGY_MIN_ZOOM, Math.min(TOPOLOGY_MAX_ZOOM, (1 / state.topologyWorldScale) * state.topologyCamera.manual));
        state.topologyFitZoom = 1 / state.topologyWorldScale;
      }
      // Reduced motion has no easing to give, and the first action frame has no
      // previous camera to ease from, so both land in one step. Everything else
      // walks, including a model set that changed underneath the view.
      trackActionZoom(targetZoom, reducedMotion || (actionMode && !state.topologyView));
      const zoom = state.topologyCamera.current;
      const zoomAnchor = state.topologyZoomAnchor;
      if (actionMode && state.topologyCamera.autoFollow && !zoomAnchor) {
        const targetPanX = -(actionBounds.centerX - width / 2) * zoom;
        const targetPanY = -(actionBounds.centerY - height / 2) * zoom;
        if (reflow || reducedMotion) {
          state.topologyCamera.panX = targetPanX;
          state.topologyCamera.panY = targetPanY;
        } else {
          state.topologyCamera.panX += (targetPanX - state.topologyCamera.panX) * ACTION_PAN_EASE;
          state.topologyCamera.panY += (targetPanY - state.topologyCamera.panY) * ACTION_PAN_EASE;
        }
      }
      if (zoomAnchor) {
        // Keep the pre-zoom world point under the cursor while zoom eases in,
        // instead of applying a one-shot pan jump against the unfinished zoom.
        state.topologyCamera.panX = zoomAnchor.screenX - viewportWidth / 2 - (zoomAnchor.worldX - width / 2) * zoom;
        state.topologyCamera.panY = zoomAnchor.screenY - viewportHeight / 2 - (zoomAnchor.worldY - height / 2) * zoom;
        if (zoom === targetZoom) state.topologyZoomAnchor = null;
      }
      const panX = state.topologyCamera.panX || 0, panY = state.topologyCamera.panY || 0;
      const zoomOutput = $("#topology-zoom-output");
      if (zoomOutput) zoomOutput.textContent = Math.round(zoom * 100) + "%";
      renderTopologyCameraState();
      ctx.save();
      ctx.translate(viewportWidth / 2 + panX, viewportHeight / 2 + panY);
      ctx.scale(zoom, zoom);
      ctx.translate(-width / 2, -height / 2);
      if (!actionMode) updateModelLayout(models, modelField);
      const modelNodeStore = actionMode ? state.actionModelNodes : state.modelNodes;
      const modelPoints = new Map(models.map(model => {
        const node = modelNodeStore.get(model.id) || { x: modelField.left + 112, y: modelField.top + 34 };
        return [model.id, { x: node.x, y: node.y, cardWidth: Math.min(220, modelField.right - modelField.left), model }];
      }));
      const modelList = [...modelPoints.values()].sort((a, b) => a.y - b.y);
      const nodeX = clusterEnabled ? center.x : gate.right + Math.max(78, (modelField.left - gate.right) * .48);
      const nodePoints = new Map();
      let nextNodeTop = clusterStackTop + clusterHeaderHeight;
      for (const card of nodeCards) {
        nodePoints.set(card.node.id, {
          x: nodeX,
          y: nextNodeTop + card.height / 2,
          node: card.node,
          resources: card.resources,
          cardHeight: card.height
        });
        nextNodeTop += card.height + nodeCardGap;
      }
      const leaderNodeId = state.status?.cluster?.leaderNode;
      const leaderPoint = nodePoints.get(leaderNodeId) || nodePoints.values().next().value;
      const ingressPoint = clusterEnabled && leaderPoint
        ? { x: leaderPoint.x - nodeCardWidth / 2, y: leaderPoint.y }
        : { x: gate.left, y: center.y };
      modelList.forEach((point, index) => {
        const portY = center.y - Math.min(94, (modelList.length - 1) * 32) / 2 + index * Math.min(47, 94 / Math.max(1, modelList.length - 1));
        const targetNodes = (point.model.nodes || []).map(id => nodePoints.get(id)).filter(Boolean);
        const sources = targetNodes.length
          ? targetNodes.map(item => ({ id: item.node.id, x: item.x + nodeCardWidth / 2, y: item.y }))
          : clusterEnabled && leaderPoint
            ? [{ id: leaderPoint.node.id, x: leaderPoint.x + nodeCardWidth / 2, y: leaderPoint.y }]
            : [{ id: null, x: gate.right, y: portY }];
        const to = { x: point.x - point.cardWidth / 2, y: point.y };
        const inputSignal = promptPulseIntensity(point.model.promptTokens, point.model.promptPulseAt, now);
        const outputRate = smoothRate("model:" + point.model.id + ":out", point.model.liveOutputRate, now);
        const cumulative = Number(point.model.inputTokens || 0) + Number(point.model.outputTokens || 0);
        const activeNodeIds = new Set(point.model.activeNodes || []);
        for (const source of sources) {
          const selected = source.id == null || activeNodeIds.has(source.id) || (activeNodeIds.size === 0 && sources.length === 1);
          const connectorActive = selected && (point.model.state === "serving" || point.model.state === "external-processing");
          const sourceInputSignal = selected ? inputSignal : 0;
          const sourceOutputRate = selected ? outputRate : 0;
          const rate = Math.max(sourceInputSignal, sourceOutputRate);
          ctx.strokeStyle = rate > 0
            ? "rgba(47,230,200,.82)"
            : cumulative > 0 && sources.length === 1
              ? "rgba(47,230,200,.32)"
              : "rgba(153,163,176,.15)";
          ctx.lineWidth = 1 + Math.min(2.5, Math.sqrt(rate) / 8);
          ctx.beginPath(); ctx.moveTo(source.x, source.y); ctx.lineTo(to.x, to.y); ctx.stroke();
          if (connectorActive) {
            const processingRgb = point.model.state === "external-processing" ? "192,153,255" : "243,189,79";
            const connectorPulse = .68 + (Math.sin(now * .008 + index) + 1) * .12;
            ctx.save();
            ctx.strokeStyle = "rgba(" + processingRgb + "," + connectorPulse + ")";
            ctx.lineWidth = 2.25;
            ctx.setLineDash([7, 5]);
            ctx.lineDashOffset = -now * .03;
            ctx.shadowColor = "rgba(" + processingRgb + ",.78)";
            ctx.shadowBlur = 10;
            ctx.stroke();
            ctx.restore();
          }
          [[sourceInputSignal, false, "rgba(143,180,255,.94)"], [sourceOutputRate, true, "rgba(47,230,200,.94)"]].forEach(([directionRate, reverse, color], direction) => {
            const particles = directionRate > 0 ? Math.min(12, Math.max(2, Math.ceil(Math.sqrt(directionRate)))) : 0;
            for (let particle = 0; particle < particles; particle++) {
              let progress = (now * (.00012 + Math.min(directionRate, 180) * .0000015) + hashUnit(particle + index * 31 + direction * 71)) % 1;
              if (reverse) progress = 1 - progress;
              ctx.fillStyle = color;
              ctx.beginPath(); ctx.arc(source.x + (to.x - source.x) * progress, source.y + (to.y - source.y) * progress, 1.5 + Math.min(2, directionRate / 90), 0, Math.PI * 2); ctx.fill();
            }
          });
        }
      });
      const nodeHitCards = [];
      for (const point of nodePoints.values()) {
        const node = point.node;
        const activity = liveNodeActivity(node.id);
        const active = activity.requests > 0;
        const telemetry = node.telemetry || {};
        const cardLeft = point.x - nodeCardWidth / 2, cardTop = point.y - point.cardHeight / 2;
        nodeHitCards.push({ id: node.id, left: cardLeft, top: cardTop, width: nodeCardWidth, height: point.cardHeight });
        ctx.fillStyle = node.reachable === false ? "rgba(25,11,15,.96)" : active ? "rgba(6,24,20,.98)" : "rgba(7,18,17,.97)";
        ctx.strokeStyle = active ? "rgba(47,230,200,.98)" : node.local ? "rgba(143,180,255,.72)" : node.reachable === false ? "rgba(255,111,125,.72)" : "rgba(47,230,200,.62)";
        ctx.lineWidth = active || node.local ? 2 : 1;
        if (active) { ctx.shadowColor = "rgba(47,230,200,.55)"; ctx.shadowBlur = 12; }
        ctx.beginPath(); ctx.roundRect(cardLeft, cardTop, nodeCardWidth, point.cardHeight, 6); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.textAlign = "left"; ctx.font = '600 11px system-ui,sans-serif';
        ctx.fillStyle = node.reachable === false ? "#ff6f7d" : "#e9fffb";
        ctx.fillText(fitCanvasText(ctx, node.name || node.id, clusterEnabled ? 116 : 94), cardLeft + 10, cardTop + 19);
        ctx.textAlign = "right"; ctx.fillStyle = node.local ? "#8fb4ff" : "rgba(153,163,176,.9)";
        const nodeRole = node.reachable === false ? node.required === false ? "OPTIONAL OFFLINE" : "OFFLINE" : node.id === leaderNodeId ? "LEADER" : String(node.labels?.role || "NODE").toUpperCase();
        ctx.fillText(nodeRole, cardLeft + nodeCardWidth - 10, cardTop + 19);
        if (clusterEnabled) {
          const platform = node.profile?.platformId || [node.system?.platform, node.system?.arch].filter(Boolean).join("-") || "unknown architecture";
          const accelerator = node.profile?.accelerators?.[0] || node.labels?.hardware || "cpu";
          ctx.textAlign = "left"; ctx.font = '8px system-ui,sans-serif'; ctx.fillStyle = "rgba(143,180,255,.72)";
          ctx.fillText(fitCanvasText(ctx, platform + " · " + accelerator, nodeCardWidth - 20), cardLeft + 10, cardTop + 35);
        }
        ctx.font = '9px system-ui,sans-serif';
        point.resources.forEach((row, rowIndex) => {
          const y = cardTop + 58 + rowIndex * 18;
          const barLeft = cardLeft + 39;
          const barWidth = nodeCardWidth - 86;
          ctx.textAlign = "left"; ctx.fillStyle = "rgba(153,163,176,.9)"; ctx.fillText(row[0], cardLeft + 10, y);
          ctx.fillStyle = "rgba(143,180,255,.13)"; ctx.fillRect(barLeft, y - 7, barWidth, 6);
          if (row[1] != null) { ctx.fillStyle = row[1] > 90 ? "#ff6f7d" : row[1] > 70 ? "#f3bd4f" : "#2fe6c8"; ctx.fillRect(barLeft, y - 7, barWidth * Math.max(0, Math.min(100, row[1])) / 100, 6); }
          ctx.textAlign = "right"; ctx.fillStyle = "rgba(242,245,247,.9)"; ctx.fillText(row[1] == null ? "–" : Math.round(row[1]) + "%", cardLeft + nodeCardWidth - 10, y);
        });
        if (clusterEnabled) {
          const temperature = telemetry.gpu?.temperatureC;
          const power = telemetry.gpu?.powerDrawW;
          const footerText = active
            ? activity.requests + " ACTIVE" + (activity.outputRate > .05 ? " · " + formatRate(activity.outputRate) + " tok/s" : activity.pending ? " · WAITING" : "")
            : temperature == null && power == null
              ? "TELEMETRY –"
              : (temperature == null ? "–" : Math.round(temperature) + "°C") + " · " + (power == null ? "–" : Math.round(power) + "W");
          ctx.textAlign = "center"; ctx.fillStyle = active ? "#2fe6c8" : "rgba(153,163,176,.8)";
          ctx.fillText(footerText, point.x, cardTop + point.cardHeight - 10);
        }
      }
      state.topologyHitNodeCards = nodeHitCards;
      const cardDrawList = [...modelPoints.values()].sort((a, b) => {
        const zDiff = modelCardZ(a.model) - modelCardZ(b.model);
        if (zDiff !== 0) return zDiff;
        return a.y - b.y || String(a.model.id).localeCompare(String(b.model.id));
      });
      if (state.topologyRaisedModelId && !modelPoints.has(state.topologyRaisedModelId)) state.topologyRaisedModelId = null;
      const hitCards = [];
      for (const point of cardDrawList) {
        ctx.save();
        const serving = point.model.state === "serving";
        const externalProcessing = point.model.state === "external-processing";
        const processing = serving || externalProcessing;
        const instantaneousModelRate = Math.max(0, Number(point.model.liveRate || 0));
        const external = point.model.state === "external" || externalProcessing;
        const warming = point.model.state === "warming" || point.model.state === "queued";
        const evicting = point.model.state === "evicting";
        const unavailable = point.model.state === "failed" || point.model.state === "unreachable";
        const hot = point.model.state === "hot" || serving;
        const pulse = warming || evicting ? .35 + (Math.sin(now * .006) + 1) * .3 : 1;
        ctx.strokeStyle = serving ? "rgba(47,230,200,.95)" : externalProcessing ? "rgba(192,153,255,.95)" : external ? "rgba(192,153,255,.65)" : hot ? "rgba(47,230,200,.6)" : warming ? "rgba(243,189,79," + pulse + ")" : evicting ? "rgba(255,126,102," + pulse + ")" : unavailable ? "rgba(255,111,125,.7)" : "rgba(143,180,255,.22)";
        ctx.fillStyle = hot ? "rgba(7,18,17,.98)" : external ? "rgba(15,10,24,.96)" : warming ? "rgba(24,19,9,.97)" : evicting || unavailable ? "rgba(25,11,9,.97)" : "rgba(8,10,15,.94)";
        const cardWidth = point.cardWidth, cardLeft = point.x - cardWidth / 2, cardTop = point.y - 34;
        hitCards.push({ id: point.model.id, left: cardLeft, top: cardTop, width: cardWidth, height: 68 });
        if (processing) {
          const computePulse = .45 + (Math.sin(now * .009 + hashUnit(point.model.id.length) * 6) + 1) * .22;
          const processingRgb = externalProcessing ? "192,153,255" : "243,189,79";
          ctx.save();
          ctx.strokeStyle = "rgba(" + processingRgb + "," + computePulse + ")";
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 5]);
          ctx.lineDashOffset = -now * .035;
          ctx.shadowColor = "rgba(" + processingRgb + ",.72)";
          ctx.shadowBlur = 13;
          ctx.beginPath(); ctx.roundRect(cardLeft - 5, cardTop - 5, cardWidth + 10, 78, 8); ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath(); ctx.roundRect(cardLeft, cardTop, cardWidth, 68, 12); ctx.fill(); ctx.stroke();
        if (processing) {
          const scanX = cardLeft + ((now * .08) % (cardWidth + 36)) - 18;
          const scan = ctx.createLinearGradient(scanX - 16, 0, scanX + 16, 0);
          const scanRgb = externalProcessing ? "192,153,255" : "243,189,79";
          scan.addColorStop(0, "rgba(" + scanRgb + ",0)"); scan.addColorStop(.5, "rgba(" + scanRgb + ",.13)"); scan.addColorStop(1, "rgba(" + scanRgb + ",0)");
          ctx.save(); ctx.beginPath(); ctx.roundRect(cardLeft, cardTop, cardWidth, 68, 12); ctx.clip(); ctx.fillStyle = scan; ctx.fillRect(scanX - 16, cardTop, 32, 68); ctx.restore();
        }
        ctx.fillStyle = serving ? "#42d77d" : externalProcessing ? "#f3bd4f" : external ? "#c099ff" : hot ? "#2fe6c8" : warming ? "#f3bd4f" : evicting ? "#ff7e66" : unavailable ? "#ff6f7d" : "#8fb4ff"; ctx.fillRect(cardLeft, cardTop, 4, 68);
        ctx.textAlign = "left"; ctx.font = '12px system-ui,sans-serif';
        const vendor = modelFamily(point.model.id).toUpperCase();
        const vendorText = fitCanvasText(ctx, vendor, 54);
        const titleWidth = Math.max(24, cardWidth - 12 - 10 - ctx.measureText(vendorText).width - 12);
        ctx.fillStyle = "rgba(242,245,247,.92)"; ctx.fillText(fitCanvasText(ctx, shortModel(point.model.name || point.model.id), titleWidth), cardLeft + 12, point.y - 15);
        ctx.textAlign = "right"; ctx.fillStyle = "rgba(143,180,255,.78)"; ctx.fillText(vendorText, cardLeft + cardWidth - 10, point.y - 15); ctx.textAlign = "left";
        ctx.fillStyle = "rgba(153,163,176,.9)";
        ctx.fillText((point.model.inputEstimated ? "~" : "") + formatCompact(point.model.inputTokens) + " in · " + formatCompact(point.model.outputTokens) + " out", cardLeft + 12, point.y + 4);
        ctx.fillStyle = serving ? "#42d77d" : externalProcessing ? "#f3bd4f" : external ? "#c099ff" : hot ? "#2fe6c8" : warming ? "#f3bd4f" : evicting ? "#ff7e66" : unavailable ? "#ff6f7d" : "rgba(143,180,255,.7)";
        const modelRateText = processing && instantaneousModelRate > .05
          ? formatRate(instantaneousModelRate) + " tok/s"
          : "";
        const modelStateText = point.model.state === "queued" ? "QUEUED" : serving ? "COMPUTE ACTIVE" : externalProcessing ? "EXTERNAL PROCESSING" : point.model.state.toUpperCase();
        ctx.fillText(fitCanvasText(ctx, modelStateText + (modelRateText ? " · " + modelRateText : ""), cardWidth - 22), cardLeft + 12, point.y + 23);
        ctx.restore();
      }
      state.topologyHitCards = hitCards;
      state.topologyView = { viewportWidth, viewportHeight, width, height, zoom, panX, panY };
      orderedConnections.forEach((connection, index) => {
        const seed = Number(String(connection.id).replace(/\D/g, "")) || index + 1;
        const from = state.threadNodes.get(connection.id);
        const slotCount = Math.max(1, Math.min(10, orderedConnections.length));
        const slotY = clusterEnabled && leaderPoint
          ? leaderPoint.y - Math.min(42, (slotCount - 1) * 8) / 2 + (index % slotCount) * Math.min(12, 42 / Math.max(1, slotCount - 1))
          : center.y - 136 + (index % slotCount) * (272 / Math.max(1, slotCount - 1));
        const ingress = { x: ingressPoint.x, y: slotY };
        const controlOne = { x: from.x + (ingress.x - from.x) * .38, y: from.y };
        const controlTwo = { x: from.x + (ingress.x - from.x) * .72, y: ingress.y };
        const inputSignal = promptPulseIntensity(connection.promptTokens, connection.promptPulseAt, now);
        const outputRate = smoothRate("connection:" + connection.id + ":out", connection.outputRate, now);
        const rate = Math.max(inputSignal, outputRate);
        const alpha = connection.live ? 1 : Math.max(0, 1 - (now - connection.fadeStartedAt) / 22500);
        ctx.strokeStyle = rate > 0 ? "rgba(47,230,200," + (.2 + alpha * .55) + ")" : "rgba(153,163,176," + alpha * .22 + ")";
        ctx.lineWidth = 1 + Math.min(2.5, Math.sqrt(rate) / 8);
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.bezierCurveTo(controlOne.x, controlOne.y, controlTwo.x, controlTwo.y, ingress.x, ingress.y); ctx.stroke();
        [[inputSignal, false, "rgba(143,180,255," + alpha * .94 + ")"], [outputRate, true, "rgba(47,230,200," + alpha * .94 + ")"]].forEach(([directionRate, reverse, color], direction) => {
          const particles = directionRate > 0 ? Math.min(10, Math.max(2, Math.ceil(Math.sqrt(directionRate)))) : 0;
          for (let particle = 0; particle < particles; particle++) {
            let progress = (now * (.00009 + Math.min(directionRate, 150) * .0000014) + hashUnit(particle + index * 17 + direction * 59)) % 1;
            if (reverse) progress = 1 - progress;
            const point = pointOnCubicCurve(from, controlOne, controlTwo, ingress, progress);
            ctx.fillStyle = color;
            ctx.beginPath(); ctx.arc(point.x, point.y, 1.5 + Math.min(2, directionRate / 80), 0, Math.PI * 2); ctx.fill();
          }
        });
        ctx.fillStyle = connection.live ? "#42d77d" : "rgba(153,163,176," + alpha * .7 + ")";
        ctx.beginPath(); ctx.arc(from.x, from.y, connection.live ? 6 : 4, 0, Math.PI * 2); ctx.fill();
        ctx.textAlign = "left"; ctx.fillStyle = "rgba(242,245,247," + alpha * .88 + ")";
        const label = connectionLabels.get(connection.id);
        ctx.fillText(label.title, from.x + 10, from.y - 8);
        ctx.fillStyle = "rgba(153,163,176," + alpha * .9 + ")";
        ctx.fillText(label.detail, from.x + 10, from.y + 13);
      });
      const summary = state.topologySummary || {};
      const promptTokens = visiblePromptTokens(summary.promptTokens, summary.promptPulseAt, now);
      const instantaneousOutputRate = Math.max(0, Number(summary.outputRate || 0));
      ctx.textAlign = "center";
      if (clusterEnabled) {
        ctx.save();
        ctx.shadowColor = "rgba(56,223,245,.45)";
        ctx.shadowBlur = summary.active ? 26 : 12;
        ctx.fillStyle = "rgba(18,43,54,.92)";
        ctx.strokeStyle = "rgba(56,223,245,.45)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(center.x - nodeCardWidth / 2, gate.top - 6, nodeCardWidth, 80, 20); ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "#e9fffb"; ctx.font = '700 17px system-ui,sans-serif'; ctx.fillText("LLooM", center.x, gate.top + 20);
        ctx.fillStyle = "rgba(153,163,176,.9)"; ctx.font = '9px system-ui,sans-serif';
        ctx.fillText(fitCanvasText(ctx, (state.status?.cluster?.id || "CLUSTER") + " · ROUTING", nodeCardWidth), center.x, gate.top + 35);
        const clusterTraffic = [
          (summary.active || 0) + " ACTIVE",
          promptTokens > 0 ? (summary.promptEstimated ? "~" : "") + formatCompact(Math.round(promptTokens)) + " PROMPT" : "NO PROMPT"
        ].join(" · ");
        ctx.fillStyle = "rgba(143,180,255,.82)";
        ctx.fillText(fitCanvasText(ctx, clusterTraffic, nodeCardWidth + 24), center.x, gate.top + 51);
        const clusterResults = formatRate(instantaneousOutputRate) + " ~T/S · " + (summary.recentErrors || 0) + " ERR/1M";
        ctx.fillText(fitCanvasText(ctx, clusterResults, nodeCardWidth + 24), center.x, gate.top + 66);
      } else {
        const chassis = ctx.createLinearGradient(gate.left, 0, gate.right, 0);
        chassis.addColorStop(0, "rgba(7,11,12,.98)"); chassis.addColorStop(.5, "rgba(20,64,63,.96)"); chassis.addColorStop(1, "rgba(7,11,12,.98)");
        ctx.fillStyle = chassis; ctx.strokeStyle = "rgba(47,230,200,.9)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(gate.left, gate.top, gate.right - gate.left, gate.bottom - gate.top, 9); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "rgba(143,180,255,.35)"; ctx.lineWidth = 1;
        for (let i = 0; i < 9; i++) { const y = gate.top + 30 + i * 25; ctx.beginPath(); ctx.moveTo(gate.left + 13, y); ctx.lineTo(gate.right - 13, y); ctx.stroke(); }
        ctx.fillStyle = "#e9fffb"; ctx.font = '700 18px system-ui,sans-serif'; ctx.fillText("LLooM", center.x, gate.top + 39);
        ctx.fillStyle = "rgba(153,163,176,.9)"; ctx.font = '10px system-ui,sans-serif'; ctx.fillText("ROUTING LOOM", center.x, gate.top + 57);
        const statRows = [["ACTIVE", summary.active || 0], ["PROMPT", promptTokens > 0 ? (summary.promptEstimated ? "~" : "") + formatCompact(Math.round(promptTokens)) + " tok" : "—"], ["OUTPUT", formatRate(instantaneousOutputRate) + " ~t/s"], ["ERRORS/1M", summary.recentErrors || 0]];
        ctx.font = '12px system-ui,sans-serif';
        statRows.forEach((row, index) => { const y = gate.top + 94 + index * 27; ctx.textAlign = "left"; ctx.fillStyle = "rgba(153,163,176,.9)"; ctx.fillText(row[0], gate.left + 18, y); ctx.textAlign = "right"; ctx.fillStyle = "rgba(242,245,247,.95)"; ctx.fillText(String(row[1]), gate.right - 18, y); });
        const resourceRows = hostResourceRows(summary.host);
        ctx.font = '9px system-ui,sans-serif';
        resourceRows.forEach((row, index) => {
          const y = gate.top + 218 + index * 24, value = row[1];
          ctx.textAlign = "left"; ctx.fillStyle = "rgba(153,163,176,.9)"; ctx.fillText(row[0], gate.left + 17, y);
          ctx.fillStyle = "rgba(143,180,255,.13)"; ctx.fillRect(gate.left + 51, y - 8, 74, 7);
          if (value != null) { ctx.fillStyle = value > 90 ? "#ff6f7d" : value > 70 ? "#f3bd4f" : "#2fe6c8"; ctx.fillRect(gate.left + 51, y - 8, 74 * Math.max(0, Math.min(100, value)) / 100, 7); }
          ctx.textAlign = "right"; ctx.fillStyle = "rgba(242,245,247,.9)"; ctx.fillText(value == null ? "–" : Math.round(value) + "%", gate.right - 17, y);
        });
        if (summary.host?.gpu) { ctx.textAlign = "center"; ctx.fillStyle = "rgba(153,163,176,.8)"; ctx.fillText(Math.round(summary.host.gpu.temperatureC) + "°C · " + Math.round(summary.host.gpu.powerDrawW) + "W", center.x, gate.bottom - 13); }
      }
      ctx.restore();
    }

    function animateTopology() {
      if (!document.hidden && !$(".topology").hidden) {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // Reduced motion still resolves the layout, it just settles it and
        // snaps the camera instead of easing both across frames.
        drawTopology(reducedMotion ? 0 : performance.now(), reducedMotion);
      }
      setTimeout(animateTopology, 50);
    }
    animateTopology();

    function renderActivity() {
      const metrics = state.metrics || { totals: {}, models: [], active: [] };
      const totals = metrics.totals || {};
      const active = metrics.active || [];
      const sampleAt = Date.parse(metrics.generatedAt) || Date.now();
      const persistence = metrics.persistence || {};
      const periodLabels = { today: "today (UTC)", "7d": "last 7 days", "30d": "last 30 days" };
      $("#metrics-scope").textContent = metrics.period === "all"
        ? persistence.enabled
          ? "all-time totals since " + new Date(persistence.since).toLocaleDateString(undefined, { timeZone: "UTC" })
          : "this process"
        : periodLabels[metrics.period] || metrics.period;
      const previous = state.trafficSample;
      const intervalSeconds = previous ? Math.max(.25, (sampleAt - previous.at) / 1000) : 1;
      const previousActive = previous?.active ?? new Map();
      const activeIds = new Set(active.map(item => item.id));
      const completedPromptBursts = new Map(previous ? (metrics.recent || [])
        .filter(item => Date.parse(item.at) > previous.at && !previousActive.has(item.id))
        .map(item => [item.id, {
          tokens: Number(item.usage?.input_tokens || (item.requestBytes || 0) / 4),
          estimated: item.usage?.input_tokens == null
        }]) : []);
      const activeTraffic = new Map(active.map(item => {
        const prior = previousActive.get(item.id);
        return [item.id, {
          promptTokens: prior ? 0 : Number(item.requestBytes || 0) / 4,
          promptEstimated: !prior,
          outputRate: Math.max(0, Number(item.outputChars || 0) - Number(prior?.outputChars || 0)) / 4 / intervalSeconds
        }];
      }));
      state.trafficSample = {
        at: sampleAt,
        inputTokens: Number(totals.inputTokens || 0),
        outputTokens: Number(totals.outputTokens || 0),
        active: new Map(active.map(item => [item.id, { outputChars: item.outputChars || 0, requestBytes: item.requestBytes || 0 }]))
      };
      $("#fabric-in").textContent = formatCompact(Math.round(Number(totals.inputTokens || 0)));
      const cacheHitRate = totals.cacheHitRate ?? null;
      $("#fabric-cache").textContent = cacheHitRate == null ? "—" : (Number(cacheHitRate) * 100).toFixed(1) + "%";
      $("#fabric-cache").title = cacheHitRate == null
        ? "Prompt prefix cache hit rate in the selected period (awaiting cache-reporting responses)."
        : formatCompact(Math.round(Number(totals.cachedTokens || 0))) + " cached / " + formatCompact(Math.round(Number(totals.cacheTrackedInputTokens || 0))) + " tracked input tokens.";
      $("#fabric-out").textContent = formatCompact(Math.round(Number(totals.outputTokens || 0)));
      const promptTokens = [...activeTraffic.values()].reduce((sum, item) => sum + item.promptTokens, 0)
        + [...completedPromptBursts.values()].reduce((sum, item) => sum + item.tokens, 0);
      const promptEstimated = [...activeTraffic.values()].some(item => item.promptTokens > 0 && item.promptEstimated)
        || [...completedPromptBursts.values()].some(item => item.tokens > 0 && item.estimated);
      const activityRenderedAt = performance.now();
      // Completed totals include one-shot embedding and non-streaming payload estimates.
      // They count toward cumulative output volume, but are not generative decode throughput.
      const liveOutputRate = [...activeTraffic.values()].reduce((sum, item) => sum + item.outputRate, 0);
      const totalDurationSeconds = Math.max(.001, Number(totals.durationMs || 0) / 1000);
      const averageInputRate = Number(totals.inputTokens || 0) / totalDurationSeconds;
      const aggregateOutputRate = totals.activeDecodeTokensPerSecond ?? null;
      $("#fabric-rate").textContent = aggregateOutputRate == null ? "—" : (totals.activeDecodeRateEstimated ? "~" : "") + formatRate(aggregateOutputRate);
      $("#fabric-rate-label").textContent = "avg tok/s";
      $("#fabric-rate").title = "Output tokens per second of generation in the selected period; idle time excluded and concurrent streams combined."
        + (totals.activeDecodeRateEstimated ? " Includes estimated tokens or older history without overlap timing." : "");
      const aggregateTotalRate = totals.activeTotalTokensPerSecond ?? null;
      $("#fabric-total-rate").textContent = aggregateTotalRate == null
        ? "—"
        : (totals.activeTotalRateEstimated ? "~" : "")
          + (Number(aggregateTotalRate) >= 1000 ? formatCompact(Math.round(Number(aggregateTotalRate))) : formatRate(aggregateTotalRate));
      $("#fabric-total-rate").title = "Combined input + output tokens per second of active request wall time in the selected period; idle time excluded and concurrent requests merged."
        + (totals.activeTotalRateEstimated ? " Includes estimated tokens or older history without overlap timing." : "");
      $("#fabric-active").textContent = formatNumber(active.length);
      state.topologySummary = {
        active: active.length,
        promptTokens,
        promptEstimated,
        promptPulseAt: promptTokens > 0 ? activityRenderedAt : null,
        outputRate: liveOutputRate,
        averageInputRate,
        averageOutputRate: aggregateOutputRate || 0,
        recentErrors: Math.max(0, Number(metrics.rolling?.minute?.errors || 0)),
        host: metrics.host || null
      };
      const recentById = new Map();
      for (const entry of (metrics.recent || []).slice().reverse()) if (entry.id && !recentById.has(entry.id)) recentById.set(entry.id, entry);
      const topologyCanvas = $("#topology-canvas");
      const availableArea = Math.max(1, (topologyCanvas?.clientWidth || 1200) * .52 * Math.max(1, (topologyCanvas?.clientHeight || 560) - 150));
      const fieldCapacity = Math.max(8, Math.min(24, Math.floor(availableArea / (170 * 48))));
      const inactiveCapacity = Math.max(0, fieldCapacity - active.length);
      const fading = [...recentById.values()].filter(item => !activeIds.has(item.id) && sampleAt - Date.parse(item.at) < 22500).slice(0, inactiveCapacity);
      const connections = active.map(item => ({ ...item, live: true, ageMs: 0 })).concat(fading.map(item => ({ ...item, ageMs: Math.max(0, sampleAt - Date.parse(item.at)) })));
      state.topologyConnections = connections.map(item => {
        const completedPrompt = completedPromptBursts.get(item.id);
        const connectionPromptTokens = item.live ? activeTraffic.get(item.id)?.promptTokens || 0 : completedPrompt?.tokens || 0;
        const inputEstimated = item.live ? true : item.usage?.input_tokens == null;
        return {
          ...item,
          model: item.resolvedModel || item.model,
          fadeStartedAt: item.live ? activityRenderedAt : activityRenderedAt - item.ageMs,
          inputTokens: Math.round(Number(item.usage?.input_tokens || (item.requestBytes || 0) / 4)),
          outputTokens: Math.round(Number(item.usage?.output_tokens || item.outputChars / 4 || 0)),
          averageRate: Number(item.durationMs || item.elapsedMs) > 0 ? Number(item.usage?.output_tokens || item.outputChars / 4 || 0) / (Number(item.durationMs || item.elapsedMs) / 1000) : 0,
          inputEstimated,
          promptTokens: connectionPromptTokens,
          promptPulseAt: connectionPromptTokens > 0 ? activityRenderedAt : null,
          outputRate: item.live ? activeTraffic.get(item.id)?.outputRate || 0 : 0,
          outputPending: item.live === true && !item.stream && !item.responseBytes
        };
      });
      const modelMetrics = new Map((metrics.models || []).map(model => [model.id, model]));
      const runtimeStates = state.status?.runtimeManager?.runtimes || {};
      const topologyModels = (state.physicalModels || []).map(model => {
        const data = modelMetrics.get(model.id) || {};
        const modelConnections = state.topologyConnections.filter(item => item.model === model.id);
        const liveConnections = state.topologyConnections.filter(item => item.live && item.model === model.id);
        const liveOutputRate = liveConnections.reduce((sum, item) => sum + item.outputRate, 0);
        const liveRate = liveOutputRate;
        const modelPromptTokens = modelConnections.reduce((sum, item) => sum + item.promptTokens, 0);
        const modelPromptPulseAt = modelConnections.reduce((latest, item) => Math.max(latest, item.promptPulseAt || 0), 0) || null;
        const inputEstimated = liveConnections.some(item => item.inputEstimated);
        const activeInput = liveConnections.reduce((sum, item) => sum + item.inputTokens, 0);
        const activeOutput = liveConnections.reduce((sum, item) => sum + item.outputTokens, 0);
        const modelTargets = model.targets || [];
        const runtimeIds = [...new Set([
          model.runtime,
          ...modelTargets.map(target => target.runtime)
        ].filter(Boolean))];
        const remoteRuntimeRefs = modelTargets
          .filter(target => target.node && target.remoteRuntime)
          .map(target => ({ node: target.node, runtime: target.remoteRuntime }));
        const remoteRuntimeIds = [...new Set(remoteRuntimeRefs.map(item => item.node + ":" + item.runtime))];
        const clusterNodes = state.status?.cluster?.nodes || {};
        const targetRuntimeStates = runtimeIds.map(runtimeId => runtimeStates[runtimeId] || {});
        const remoteRuntimeStates = remoteRuntimeRefs
          .map(item => clusterNodes[item.node]?.runtimeManager?.runtimes?.[item.runtime])
          .filter(Boolean);
        const observedRuntimeStates = [...targetRuntimeStates, ...remoteRuntimeStates];
        const runtimeState = model.runtime
          ? runtimeStates[model.runtime] || {}
          : {
              healthy: observedRuntimeStates.some(item => item.healthy === true),
              status: observedRuntimeStates.some(item => ["running", "external"].includes(item.status))
                ? "running"
                : observedRuntimeStates.find(item => ["queued", "starting", "warming", "draining", "stopping"].includes(item.status))?.status
                  || observedRuntimeStates.find(item => item.status === "failed")?.status
                  || observedRuntimeStates.find(item => ["stopped", "idle"].includes(item.status))?.status
                  || "idle",
              members: observedRuntimeStates.flatMap(item => item.members || []),
              activeRequests: observedRuntimeStates.reduce((sum, item) => sum + Number(item.activeRequests || 0), 0),
              queuedRequests: observedRuntimeStates.reduce((sum, item) => sum + Number(item.queuedRequests || 0), 0),
              admissionQueuedRequests: observedRuntimeStates.reduce((sum, item) => sum + Number(item.admissionQueuedRequests || 0), 0),
              maxConcurrency: observedRuntimeStates.reduce((sum, item) => sum + Number(item.maxConcurrency || 0), 0) || 1,
              port: observedRuntimeStates.length === 1 ? observedRuntimeStates[0].port : null,
              lastRequestedAt: observedRuntimeStates.map(item => item.lastRequestedAt).filter(Boolean).sort().at(-1) || null
            };
        const runtimeStatus = runtimeState.status || "idle";
        const runtimeLoaded = runtimeState.healthy === true || runtimeStatus === "running" || runtimeStatus === "external";
        const transitioning = runtimeStatus === "starting" || runtimeStatus === "warming"
          ? "warming"
          : runtimeStatus === "queued"
            ? "queued"
            : runtimeStatus === "draining" || runtimeStatus === "stopping"
              ? "evicting"
              : null;
        // Lifecycle truth wins over traffic. A queued request connected to a
        // cold backend is not serving yet, and a draining backend remains
        // visibly evicting until the process/container is actually gone.
        const hasManagedRuntime = runtimeIds.length > 0 || remoteRuntimeRefs.length > 0;
        const isExternal = !hasManagedRuntime;
        const remoteOnlyUnreachable = !runtimeIds.length && remoteRuntimeRefs.length > 0
          && remoteRuntimeRefs.every(item => clusterNodes[item.node]?.reachable === false);
        const stateLabel = remoteOnlyUnreachable
          ? "unreachable"
          : liveConnections.length
            ? hasManagedRuntime ? "serving" : "external-processing"
            : transitioning || (runtimeLoaded ? "hot" : isExternal ? "external" : runtimeStatus === "failed" ? "failed" : "cold");
        const lastActiveAt = data.last?.at || runtimeState.lastRequestedAt || null;
        const lastActiveMs = Date.parse(lastActiveAt || "");
        // Activity weight controls card motion; current traffic controls framing.
        // Presentation only; it never affects routing or runtime state.
        const actionWeight = modelActivityWeight({ state: stateLabel, liveRate, lastActiveAt }, sampleAt);
        const agedOut = stateLabel === "cold" && (!Number.isFinite(lastActiveMs) || sampleAt - lastActiveMs > TOPOLOGY_COLD_MODEL_TTL_MS);
        const nodes = [...new Set([
          ...((model.targets || []).map(target => target.node).filter(Boolean)),
          ...(runtimeState.members || []).map(member => member.node).filter(Boolean),
          runtimeState.node
        ].filter(Boolean))];
        const activeNodes = [...new Set([
          ...liveConnections.map(item => item.node).filter(Boolean),
          ...(liveConnections.length ? (runtimeState.members || []).map(member => member.node).filter(Boolean) : [])
        ])];
        return { id: model.id, name: model.name || model.id, upstreamModel: model.upstreamModel, routeIds: model.routeIds || [], placement: isExternal ? "external" : "local", nodes, activeNodes, runtimeIds: [...runtimeIds, ...remoteRuntimeIds], runtimeStatus: runtimeState, inputTokens: Number(data.inputTokens || 0) + activeInput, cachedTokens: Number(data.cachedTokens || 0), cacheTrackedInputTokens: Number(data.cacheTrackedInputTokens || 0), cacheHitRate: data.cacheHitRate == null ? null : Number(data.cacheHitRate), inputEstimated, outputTokens: Number(data.outputTokens || 0) + activeOutput, liveRate, liveOutputRate, promptTokens: modelPromptTokens, promptPulseAt: modelPromptPulseAt, averageRate: data.decodeTokensPerSecond == null ? null : Number(data.decodeTokensPerSecond), activeDecodeRate: data.activeDecodeTokensPerSecond == null ? null : Number(data.activeDecodeTokensPerSecond), activeTotalRate: data.activeTotalTokensPerSecond == null ? null : Number(data.activeTotalTokensPerSecond), state: stateLabel, actionWeight, lastActiveAt, agedOut };
      });
      state.topologyCatalogModels = topologyModels;
      applyTopologyModelFilter();
    }

    async function refreshActivity() {
      if (document.hidden) return;
      try {
        state.metrics = await getJson("/gateway/metrics?period=" + encodeURIComponent(state.metricsPeriod));
        renderActivity();
        const marker = $("#activity-state");
        marker.querySelector(".dot").className = "dot ok pulse";
        marker.querySelector("span:last-child").textContent = "live";
      } catch (error) {
        const marker = $("#activity-state");
        marker.querySelector(".dot").className = "dot bad";
        marker.querySelector("span:last-child").textContent = "telemetry offline";
      }
    }

    function showOutput(value) {
      state.output = value;
      $("#output").textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
    }

    async function refresh() {
      if (document.hidden) return;
      const healthPill = $("#health");
      healthPill?.classList.add("refreshing");
      try {
        const security = await getJson("/gateway/security");
        state.security = security;
        if ((security.authRequired || security.adminAuthRequired) && !headers().authorization) {
          // Best-effort: models/status may 401 until a key is provided.
        }
        const [health, models, status, library, backends] = await Promise.all([
          getJson("/health"),
          getJson("/gateway/models").catch(error => ({ models: [], error: error.message })),
          getJson("/gateway/status" + (typeof presenceView === "string" && presenceView === "live" ? "?memoryUsage=1" : ""))
            .catch(error => ({ error: error.message })),
          getJson("/gateway/library").catch(error => ({ error: error.message })),
          getJson("/gateway/backends").catch(error => ({ backends: [], error: error.message })),
        ]);
        state.models = models.models || [];
        // Routing aliases remain in the catalog, but topology is physical:
        // local, federated, and external members are independently visible.
        state.physicalModels = physicalTopologyModels(state.models);
        state.status = status;
        state.library = library;
        state.backends = backends.backends || [];
        renderModels();
        renderRuntimes();
        renderBackends();
        renderLibrary();
        void renderFleetProfiles();
        renderNodeInspector();
        const authHint = security.adminAuthRequired
          ? "admin auth on"
          : security.authRequired
            ? "auth required"
            : "local open";
        setHealth(Boolean(health.ok), (health.name || "online") + " · " + authHint);
      } catch (error) {
        setHealth(false, "offline");
        showOutput({ error: error.message });
      } finally {
        healthPill?.classList.remove("refreshing");
      }
    }

    function formPayload(form) {
      const data = new FormData(form);
      const payload = {};
      for (const [key, value] of data.entries()) {
        if (value !== "") payload[key] = value;
      }
      for (const input of form.querySelectorAll('input[type="checkbox"]')) {
        payload[input.name] = input.checked;
      }
      for (const key of ["port", "contextWindow"]) {
        if (payload[key] != null) payload[key] = Number(payload[key]);
      }
      return payload;
    }

    $("#refresh").addEventListener("click", refresh);
    $("#metrics-period").addEventListener("change", event => {
      state.metricsPeriod = event.currentTarget.value;
      state.trafficSample = null;
      refreshActivity();
    });
    $("#topology-model-filter").addEventListener("click", () => {
      if (!state.topologyAgedModelCount) return;
      state.showAllTopologyModels = !state.showAllTopologyModels;
      applyTopologyModelFilter();
    });
    function fitTopologyCameraToModels() {
      const canvas = $("#topology-canvas");
      const clusterNodes = state.status?.cluster?.enabled ? Object.values(state.status?.cluster?.nodes || {}) : [];
      const actionMode = state.topologyViewMode === "action";
      const worldScale = actionMode
        ? ACTION_WORLD_SCALE
        : topologyRequiredWorldScale(
            state.topologyModels || [],
            clusterNodes,
            canvas?.clientWidth || 1200,
            canvas?.clientHeight || 640
          );
      state.topologyCamera.manual = 1;
      state.topologyCamera.userZoom = null;
      state.topologyCamera.autoFollow = true;
      state.topologyCamera.frameKey = "";
      state.topologyCamera.panX = 0;
      state.topologyCamera.panY = 0;
      state.topologyZoomAnchor = null;
      state.topologyWorldScale = worldScale;
      state.topologyFitZoom = actionMode ? state.topologyFitZoom : 1 / worldScale;
      // Re-resolve the scene so the next frame refits instead of easing from a
      // camera that belonged to the previous mode or model set.
      state.topologySceneKey = "";
      state.modelLayoutTargetKey = "";
      if (!actionMode) state.topologyCamera.current = 1 / worldScale;
      renderTopologyViewMode();
    }
    function resetTopologyCamera() {
      fitTopologyCameraToModels();
    }
    function seedActionModelNodes() {
      // Start cards near their columnar positions so the first action frames
      // read as the rack flowing into the live cluster rather than a jump cut.
      for (const model of state.topologyModels || []) {
        if (state.actionModelNodes.has(model.id)) continue;
        const source = state.modelNodes.get(model.id);
        if (source) state.actionModelNodes.set(model.id, { x: source.x, y: source.y, vx: 0, vy: 0 });
      }
    }
    function setTopologyViewMode(mode) {
      if (mode !== "action" && mode !== "columns") return;
      if (state.topologyViewMode === mode) return;
      state.topologyViewMode = mode;
      state.topologyCamera.autoFollow = true;
      state.topologyCamera.manual = 1;
      state.topologyCamera.userZoom = null;
      state.topologyCamera.frameKey = "";
      state.topologyCamera.panX = 0;
      state.topologyCamera.panY = 0;
      state.topologyZoomAnchor = null;
      state.topologyPanDrag = null;
      if (mode === "action") seedActionModelNodes();
      else state.actionModelNodes.clear();
      try { localStorage.setItem("lloom_topology_view", mode); } catch { /* private mode */ }
      fitTopologyCameraToModels();
      renderTopologyCameraState();
    }
    $("#topology-view-mode").addEventListener("click", () => {
      setTopologyViewMode(state.topologyViewMode === "action" ? "columns" : "action");
    });
    function setTopologyInteractionFocused(focused, { focusCanvas = false } = {}) {
      const canvas = $("#topology-canvas");
      const interactionState = $("#topology-interaction-state");
      state.topologyInteractionFocused = Boolean(focused);
      canvas.classList.toggle("interaction-focused", state.topologyInteractionFocused);
      interactionState.classList.toggle("active", state.topologyInteractionFocused);
      interactionState.textContent = state.topologyInteractionFocused ? "PAN / ZOOM ON · ESC" : "CLICK TO PAN / ZOOM";
      if (state.topologyInteractionFocused && focusCanvas && document.activeElement !== canvas) {
        canvas.focus({ preventScroll: true });
      } else if (!state.topologyInteractionFocused && document.activeElement === canvas) {
        canvas.blur();
      }
    }
    function adjustTopologyZoom(delta, anchor) {
      const camera = state.topologyCamera;
      const view = state.topologyView;
      // A wheel notch nudges the zoom that is actually on screen. The camera's
      // eased position is what the user can see, and it is also what the user's
      // own zoom means once they have set one, so both paths start from there
      // rather than from a fresh fit the camera may still be easing away from.
      const userZoom = Number(camera.userZoom) || 0;
      const beforeZoom = userZoom > 0
        ? userZoom
        : Math.max(TOPOLOGY_MIN_ZOOM, Math.min(TOPOLOGY_MAX_ZOOM, Number(camera.current) || camera.target || state.topologyFitZoom || 1));
      const nextZoom = Math.max(TOPOLOGY_MIN_ZOOM, Math.min(TOPOLOGY_MAX_ZOOM, beforeZoom + delta));
      if (nextZoom === beforeZoom) return;
      // A deliberate zoom owns only the zoom until reset. Automatic panning may
      // still keep the active set centred unless the user also drags the view.
      camera.userZoom = nextZoom;
      // A manual zoom is a setting, not a starting point for autozoom: it is not
      // clamped against the fit and it may sit either side of it. Zooming in and
      // zooming out are independent of the fit until the reset control clears it.
      camera.manual = camera.userZoom / (state.topologyFitZoom || nextZoom);
      renderTopologyCameraState();
      if (!view || !anchor || !view.zoom) {
        state.topologyZoomAnchor = null;
        return;
      }
      const world = topologyWorldFromScreen(anchor.x, anchor.y, view);
      state.topologyZoomAnchor = { screenX: anchor.x, screenY: anchor.y, worldX: world.x, worldY: world.y };
    }
    function topologyScreenPoint(event, canvas) {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }
    function topologyWorldFromScreen(screenX, screenY, view) {
      const panX = view.panX || 0, panY = view.panY || 0;
      return {
        x: (screenX - view.viewportWidth / 2 - panX) / view.zoom + view.width / 2,
        y: (screenY - view.viewportHeight / 2 - panY) / view.zoom + view.height / 2
      };
    }
    function hitTopologyModelCard(screenX, screenY) {
      const view = state.topologyView;
      const cards = state.topologyHitCards || [];
      if (!view || !cards.length) return null;
      const world = topologyWorldFromScreen(screenX, screenY, view);
      for (let index = cards.length - 1; index >= 0; index--) {
        const card = cards[index];
        if (world.x >= card.left && world.x <= card.left + card.width && world.y >= card.top && world.y <= card.top + card.height) return card.id;
      }
      return null;
    }
    function hitTopologyNodeCard(screenX, screenY) {
      const view = state.topologyView;
      const cards = state.topologyHitNodeCards || [];
      if (!view || !cards.length) return null;
      const world = topologyWorldFromScreen(screenX, screenY, view);
      for (let index = cards.length - 1; index >= 0; index--) {
        const card = cards[index];
        if (world.x >= card.left && world.x <= card.left + card.width && world.y >= card.top && world.y <= card.top + card.height) return card.id;
      }
      return null;
    }
    $("#topology-zoom-out").addEventListener("click", () => {
      setTopologyInteractionFocused(true, { focusCanvas: true });
      adjustTopologyZoom(-.1);
    });
    $("#topology-zoom-in").addEventListener("click", () => {
      setTopologyInteractionFocused(true, { focusCanvas: true });
      adjustTopologyZoom(.1);
    });
    $("#topology-zoom-reset").addEventListener("click", resetTopologyCamera);
    $("#topology-canvas").addEventListener("wheel", event => {
      if (!state.topologyInteractionFocused) return;
      event.preventDefault();
      const canvas = event.currentTarget;
      adjustTopologyZoom(event.deltaY > 0 ? -.08 : .08, topologyScreenPoint(event, canvas));
    }, { passive: false });
    $("#topology-canvas").addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      const canvas = event.currentTarget;
      const wasFocused = state.topologyInteractionFocused;
      setTopologyInteractionFocused(true, { focusCanvas: true });
      const point = topologyScreenPoint(event, canvas);
      state.topologyPanDrag = {
        pointerId: event.pointerId,
        startX: point.x,
        startY: point.y,
        originPanX: state.topologyCamera.panX || 0,
        originPanY: state.topologyCamera.panY || 0,
        pannable: wasFocused,
        moved: false
      };
      if (wasFocused) canvas.setPointerCapture(event.pointerId);
    });
    $("#topology-canvas").addEventListener("pointermove", event => {
      const drag = state.topologyPanDrag;
      const canvas = event.currentTarget;
      if (!drag || drag.pointerId !== event.pointerId) {
        const point = topologyScreenPoint(event, canvas);
        canvas.style.cursor = hitTopologyModelCard(point.x, point.y) || hitTopologyNodeCard(point.x, point.y) ? "pointer" : state.topologyInteractionFocused ? "grab" : "default";
        return;
      }
      if (!drag.pannable) return;
      const point = topologyScreenPoint(event, canvas);
      const dx = point.x - drag.startX, dy = point.y - drag.startY;
      if (!drag.moved && (dx * dx + dy * dy) < 25) return;
      drag.moved = true;
      state.topologyZoomAnchor = null;
      // Manual panning suspends the action-view auto-follow until reset.
      state.topologyCamera.autoFollow = false;
      renderTopologyCameraState();
      canvas.classList.add("is-panning");
      state.topologyCamera.panX = drag.originPanX + dx;
      state.topologyCamera.panY = drag.originPanY + dy;
    });
    function endTopologyPan(event) {
      const drag = state.topologyPanDrag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const canvas = event.currentTarget;
      canvas.classList.remove("is-panning");
      state.topologyPanDrag = null;
      if (drag.moved) return;
      const point = topologyScreenPoint(event, canvas);
      const modelId = hitTopologyModelCard(point.x, point.y);
      if (modelId) openModelInspector(modelId);
      else {
        const nodeId = hitTopologyNodeCard(point.x, point.y);
        if (nodeId) openNodeInspector(nodeId);
        else { closeModelInspector(); closeNodeInspector(); }
      }
    }
    $("#topology-canvas").addEventListener("pointerup", endTopologyPan);
    $("#topology-canvas").addEventListener("pointercancel", endTopologyPan);
    $("#topology-canvas").addEventListener("focus", () => setTopologyInteractionFocused(true));
    $("#topology-canvas").addEventListener("blur", event => {
      if (!event.relatedTarget || !$(".topology").contains(event.relatedTarget)) {
        setTopologyInteractionFocused(false);
      }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && state.topologyInteractionFocused) {
        setTopologyInteractionFocused(false);
      }
    });
    document.addEventListener("pointerdown", event => {
      if (state.topologyInteractionFocused && !$(".topology").contains(event.target)) {
        setTopologyInteractionFocused(false);
      }
    }, true);
    $("#model-inspector-close").addEventListener("click", closeModelInspector);
    $("#node-inspector-close").addEventListener("click", closeNodeInspector);
    $("#copy-output").addEventListener("click", async () => {
      await navigator.clipboard.writeText($("#output").textContent);
    });
    $("#setup-form").addEventListener("submit", async event => {
      event.preventDefault();
      const params = new URLSearchParams(formPayload(event.currentTarget));
      showOutput(await getJson("/gateway/setup/plan?" + params));
    });
    $("#onboard-plan").addEventListener("click", async () => {
      const params = new URLSearchParams(formPayload($("#setup-form")));
      showOutput(await getJson("/gateway/onboarding/plan?" + params));
    });
    $("#model-form").addEventListener("submit", async event => {
      event.preventDefault();
      showOutput(await postJson("/gateway/models/import-plan", formPayload(event.currentTarget)));
    });
    $("#community-form").addEventListener("submit", async event => {
      event.preventDefault();
      const params = new URLSearchParams(formPayload(event.currentTarget));
      showOutput(await getJson("/gateway/community/recommendations?" + params));
    });
    $("#pack-form").addEventListener("submit", async event => {
      event.preventDefault();
      showOutput(await postJson("/gateway/recipe-packs/plan", formPayload(event.currentTarget)));
    });
    document.addEventListener("click", async event => {
      const apply = event.target.closest("button[data-apply]");
      if (!apply) return;
      const targets = {
        setup: {
          form: $("#setup-form"),
          path: "/gateway/setup/apply",
          confirm: "Apply this LLooM setup change now?",
        },
        onboard: {
          form: $("#setup-form"),
          path: "/gateway/onboarding/apply",
          confirm: "Run the LLooM onboarding flow now?",
        },
        model: {
          form: $("#model-form"),
          path: "/gateway/models/import",
          confirm: "Apply this LLooM model change now?",
        },
        pack: {
          form: $("#pack-form"),
          path: "/gateway/recipe-packs/import",
          confirm: "Import this recipe pack now?",
        },
        community: {
          form: $("#community-form"),
          path: "/gateway/community/import",
          confirm: "Import the selected community recommendation now?",
        },
      };
      const target = targets[apply.dataset.apply];
      if (!target) return;
      if (!ensureAdminKeyIfNeeded()) return;
      if (!window.confirm(target.confirm)) return;
      const payload = { ...formPayload(target.form), yes: true };
      showOutput(await postJson(target.path, payload));
      await refresh();
    });
    document.addEventListener("click", async event => {
      const button = event.target.closest("button[data-backend-action]");
      if (!button) return;
      const backend = button.dataset.backend;
      if (button.dataset.backendAction === "plan") {
        showOutput(await getJson("/gateway/backends/" + encodeURIComponent(backend) + "/plan"));
        return;
      }
      if (!ensureAdminKeyIfNeeded()) return;
      if (!window.confirm("Install or link backend " + backend + " now?")) return;
      showOutput(await postJson("/gateway/backends/" + encodeURIComponent(backend) + "/install", { yes: true }));
      await refresh();
    });
    document.addEventListener("click", async event => {
      const button = event.target.closest("button[data-runtime]");
      if (!button) return;
      if (!ensureAdminKeyIfNeeded()) return;
      const runtime = button.dataset.runtime;
      const action = button.dataset.action;
      const path = "/gateway/runtimes/" + encodeURIComponent(runtime) + "/" + action;
      showOutput(await postJson(path, action === "start" ? { warmup: true } : {}));
      await refresh();
    });
    $("#warm-all").addEventListener("click", async () => {
      const runtimes = Object.keys(state.status?.runtimeManager?.runtimes || {});
      const results = [];
      for (const runtime of runtimes) {
        results.push(await postJson("/gateway/runtimes/" + encodeURIComponent(runtime) + "/warmup", {}));
      }
      showOutput(results);
      await refresh();
    });

    {
      let savedView = null;
      try { savedView = localStorage.getItem("lloom_topology_view"); } catch { /* private mode */ }
      if (savedView === "action") state.topologyViewMode = "action";
      renderTopologyViewMode();
      renderTopologyCameraState();
    }
    refresh();
    refreshActivity();
    setInterval(refreshActivity, 1000);
    setInterval(refresh, 2000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        refresh();
        refreshActivity();
      }
    });
  </script>
</body>
</html>`;

export function renderDashboardPage() {
  return DASHBOARD_HTML.replace('</style>', () => presenceStyles + sceneStyles + '\n  </style>')
    .replace('<body>', () => '<body>' + presenceNav)
    .replace(
      '<main>',
      '<main><aside id="presence-memory-safety" role="alert" hidden><strong>YOLO mode</strong> · Memory safety is disabled. Loading a model can exhaust this machine’s memory.</aside><div class="presence-heading" data-presence-panel="live"><div><h2>Your AI, in motion.</h2><p>Your hardware. Your models. One gateway.</p></div><button type="button" class="primary" data-add-model>Add model</button></div>'
    )
    .replace('<section class="topology"', '<section data-presence-panel="live" class="topology"')
    .replace(
      '<details class="operations-dock">',
      () => presenceViews + '<details class="operations-dock" data-presence-panel="settings" hidden>'
    )
    .replace(
      '    refresh();\n    refreshActivity();',
      () =>
        'const buildMemoryMap = (' +
        buildMemoryMap.toString() +
        ');\n' +
        presenceScript +
        sceneScript +
        '\n    refresh();\n    refreshActivity();'
    );
}
