/* AI六边形 7.51.73 / WNT / MIT. 原生面板、题号、对话和主题。见 LICENSE.txt。 */
(() => {
  function h(tag, attrs, kids) {
      const el = document.createElement(tag);
      if (attrs) for (const k in attrs) {
          const v = attrs[k];
          if (v === undefined || v === null || v === false) continue;
          if (k === "style") Object.assign(el.style, v);
          else if (k === "class") el.className = v;
          else if (k === "tip") el.dataset.tip = v;
          else el[k] = v;
      }
      if (typeof kids === "function") { kids(el); return el; }
      const list = kids === undefined || kids === null ? [] : [].concat(kids);
      for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (c === null || c === undefined || c === false) continue;
          el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
      }
      return el;
  }
      const PANEL_CSS = `
  :host { all: initial; }
  :host {
      --ac: #2563eb; --ac-h: #1d4ed8; --ac-s: #eef4ff; --ac-b: #c9dafe;
      --ok: #15a34a; --ok-s: #eefaf3; --ok-b: #b8e6cb;
      --wr: #c2740a; --wr-s: #fff8ec; --wr-b: #f4dcae;
      --er: #dc2626; --er-s: #fef2f2; --er-b: #f8c9c9;
      --t1: #101828; --t2: #384252; --t3: #697586; --t4: #98a2b3;
      --bg: #f3f5f9; --sf: #ffffff;
      --ln: #e3e7ee; --ln2: #eef0f5; --fill: #f2f4f8;
      --ink: #ffffff;
      --chip: #667085;
      --r1: 6px; --r2: 9px; --r3: 12px;
      --sh1: 0 1px 2px rgba(16,24,40,.06);
      --sh2: 0 4px 12px -4px rgba(16,24,40,.16), 0 1px 3px rgba(16,24,40,.06);
      --sh3: 0 18px 44px -14px rgba(16,24,40,.32), 0 2px 8px rgba(16,24,40,.10);
  }
  @media (prefers-color-scheme: dark) {
      :host {
          --ac: #5b9bff; --ac-h: #7cb0ff; --ac-s: #16233c; --ac-b: #2c4570;
          --ok: #3ddc84; --ok-s: #12281c; --ok-b: #2a5138;
          --wr: #f5b93b; --wr-s: #2a2213; --wr-b: #56431f;
          --er: #ff6b6b; --er-s: #2b1919; --er-b: #5a2a2a;
          --t1: #f2f4f7; --t2: #cdd3dc; --t3: #9aa3b2; --t4: #6b7480;
          --bg: #14171d; --sf: #1b1f26; --ln: #2b3138; --ln2: #232830; --fill: #252b33;
          --ink: #0b1220; --chip: #4b5563;
          --sh1: 0 1px 2px rgba(0,0,0,.4);
          --sh2: 0 4px 12px -4px rgba(0,0,0,.6), 0 1px 3px rgba(0,0,0,.4);
          --sh3: 0 18px 44px -14px rgba(0,0,0,.8), 0 2px 8px rgba(0,0,0,.5);
      }
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  button, input, select, textarea { font: inherit; color: inherit; outline: none; }
  button { cursor: pointer; border: none; background: none; }
  :focus-visible { outline-width: 2px; outline-style: solid; outline-color: var(--ac);
                   outline-offset: 2px; border-radius: 3px; }
  .hide { display: none !important; }
  .pg, .lg .t, .sum, .qn, .in { font-variant-numeric: tabular-nums; }
  .box { font: var(--fs, 13px)/1.55 -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
         color: var(--t2); letter-spacing: .2px; width: 520px; position: relative;
         display: flex; flex-direction: column; background: var(--sf); overflow: hidden;
         border-radius: 14px; box-shadow: 0 0 0 1px var(--ln), var(--sh3); }
  .box.hidden { display: none; }
  .box.mini { width: auto; border-radius: 999px; }
  .box.mini .tabs, .box.mini .pages, .box.mini .foot, .box.mini .author,
  .box.mini .acts, .box.mini .brand .name, .box.mini .stat .tp { display: none; }
  .box.mini .head { border-bottom: none; padding: 7px 12px; background: var(--sf); }
  .head { display: flex; align-items: center; gap: 9px; padding: 8px 10px; flex: none;
          cursor: move; user-select: none; border-bottom: 1px solid var(--ln2);
          background: linear-gradient(180deg, var(--sf), var(--bg)); }
  .brand { display: flex; align-items: center; gap: 7px; flex: none; font-weight: 600; }
  .brand b { width: 24px; height: 24px; flex: none; border-radius: 8px; font-size: 13px;
             color: var(--ink); display: flex; align-items: center; justify-content: center;
             background: linear-gradient(135deg, var(--ac), var(--ac-h)); box-shadow: var(--sh1); }
  .brand .name { white-space: nowrap; font-size: 13px; color: var(--t1); letter-spacing: .4px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--t4); flex: none;
         box-shadow: 0 0 0 3px rgba(152,162,179,.22); }
  .dot.run { background: var(--ok); animation: pulse 1.8s infinite; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 2px rgba(21,163,74,.28) }
                     70% { box-shadow: 0 0 0 7px rgba(21,163,74,0) }
                     100% { box-shadow: 0 0 0 2px rgba(21,163,74,0) } }
  .stat { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; font-size: 12px; }
  .stat .pg { flex: none; padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 600;
              color: var(--ok); background: var(--ok-s); border: 1px solid var(--ok-b); }
  .stat .tp { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
              color: var(--wr); font-size: 11.5px; }
  .acts, .vis { display: flex; align-items: center; gap: 4px; flex: none; }
  .ic { width: 26px; height: 26px; border-radius: var(--r2); color: var(--t3); font-size: 13px;
        display: flex; align-items: center; justify-content: center; transition: background .15s, color .15s; }
  .ic:hover { background: var(--fill); color: var(--ac); }
  .ic.danger:hover { background: var(--er-s); color: var(--er); }
  .ic:disabled { opacity: .35; cursor: not-allowed; }
  .ic:disabled:hover { background: none; color: var(--t3); }
  .run-btn { height: 26px; padding: 0 13px; border-radius: 999px; color: var(--ink); font-size: 12px;
             font-weight: 600; letter-spacing: .3px; background: var(--ok); box-shadow: var(--sh1);
             transition: filter .15s, background .2s; }
  .run-btn:hover { filter: brightness(1.07); }
  .run-btn.off { background: var(--t3); }
  .tabs { display: flex; flex: none; padding: 6px 8px; gap: 3px; border-bottom: 1px solid var(--ln2);
          background: var(--bg); overflow-x: auto; scrollbar-width: none; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab { position: relative; flex: none; padding: 5px 10px; border-radius: var(--r2); font-size: 12px;
         font-weight: 500; color: var(--t3); white-space: nowrap; transition: background .15s, color .15s; }
  .tab:hover { color: var(--t1); background: rgba(105,117,134,.12); }
  .tab.on { color: var(--ac); background: var(--sf); font-weight: 600; box-shadow: var(--sh1); }
  .tab .bd { display: inline-block; min-width: 16px; height: 16px; padding: 0 4px; margin-left: 4px;
             border-radius: 999px; background: var(--chip); color: #fff; font-size: 10px; line-height: 16px;
             text-align: center; font-weight: 600; }
  .tab.on .bd { background: var(--ac); color: var(--ink); }
  .tab .bd.warn { background: var(--wr); color: #fff; }
  .tab .bd.error { background: var(--er); color: #fff; }
  .seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: var(--r2); background: var(--fill);
         border: 1px solid var(--ln2); flex: none; }
  .seg-btn { padding: 3px 12px; border-radius: var(--r1); font-size: 12px; font-weight: 500; color: var(--t3);
             white-space: nowrap; transition: background .15s, color .15s; }
  .seg-btn:hover { color: var(--t1); }
  .seg-btn.on { background: var(--sf); color: var(--ac); font-weight: 600; box-shadow: var(--sh1); }
  .prog-pane { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .pages { flex: none; min-height: 0; }
  .page { display: none; height: 100%; flex-direction: column; }
  .page.on { display: flex; }
  .scroll { flex: 1; overflow: auto; background: var(--bg); }
  .scroll::-webkit-scrollbar, .qgrid::-webkit-scrollbar, .dc::-webkit-scrollbar { width: 9px; height: 9px; }
  .scroll::-webkit-scrollbar-track, .qgrid::-webkit-scrollbar-track, .dc::-webkit-scrollbar-track { background: none; }
  .scroll::-webkit-scrollbar-thumb, .qgrid::-webkit-scrollbar-thumb, .dc::-webkit-scrollbar-thumb {
        border-radius: 999px; border: 3px solid transparent; background-clip: padding-box;
        background-color: rgba(105,117,134,.3); }
  .scroll::-webkit-scrollbar-thumb:hover, .qgrid::-webkit-scrollbar-thumb:hover,
  .dc::-webkit-scrollbar-thumb:hover { background-color: rgba(105,117,134,.55); }
  .phead { display: flex; align-items: center; gap: 7px; flex: none; padding: 9px 12px;
           border-bottom: 1px solid var(--ln2); font-size: 11px; color: var(--t3); background: var(--sf); }
  .phead b { color: var(--t1); font-size: 13.5px; font-weight: 600; letter-spacing: .3px; }
  .phead .sp { flex: 1; }
  .phead .sum { padding: 1px 7px; border-radius: 999px; background: var(--fill); color: var(--t3); }
  .phead button { font-size: 11.5px; font-weight: 500; color: var(--ac); padding: 3px 7px;
                  border-radius: var(--r1); transition: background .15s; }
  .phead button:hover { background: var(--ac-s); }
  .phead button.del { color: var(--er); }
  .phead button.del:hover { background: var(--er-s); }
  .phead button:disabled { color: var(--t4); cursor: not-allowed; background: none; }
  .card { margin: 9px 10px; padding: 11px 12px; border-radius: var(--r3); background: var(--sf);
          border: 1px solid var(--ln2); box-shadow: var(--sh1); overflow: hidden; }
  .ct { display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; color: var(--t1); }
  .ct::before { content: ""; flex: none; width: 3px; height: 12px; border-radius: 2px; background: var(--ac); }
  .card > .ct { margin-bottom: 8px; }
  .hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
  .hd .ct { margin: 0; }
  .lnk { padding: 2px 6px; margin-right: -6px; border: 0; background: none; color: var(--ac); font-size: 11px;
         font-weight: 500; cursor: pointer; border-radius: var(--r1); transition: background .15s; }
  .lnk::after { content: " ›"; }
  .lnk:hover { background: var(--ac-s); }
  .notes { margin: 10px 12px; padding: 8px 11px; background: var(--ac-s); border: 1px solid var(--ac-b);
           border-radius: var(--r2); font-size: 11.5px; color: var(--t2); line-height: 1.75; }
  .notes ul { padding-left: 17px; }
  .notes li { margin: 2px 0; }
  .notes code { padding: 1px 5px; border-radius: 4px; background: var(--sf); border: 1px solid var(--ac-b);
                font-family: Consolas, monospace; font-size: 11px; color: var(--ac-h); }
  .sep { display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: var(--t1); }
  .sep .cnt { font-weight: 400; font-size: 11px; color: var(--t4); }
  .sep::after { content: ""; flex: 1; }
  .grp { margin: 9px 10px; border-radius: var(--r3); background: var(--sf); border: 1px solid var(--ln2);
         box-shadow: var(--sh1); overflow: hidden; }
  .grp > summary.sep { cursor: pointer; list-style: none; padding: 11px 12px; transition: background .15s; }
  .grp > summary.sep::-webkit-details-marker { display: none; }
  .grp > summary.sep:hover { background: var(--fill); }
  .grp:not([open]) > :not(summary) { display: none; }
  .grp > summary.sep::before { content: "▸"; flex: none; width: 12px; text-align: center;
         font-size: 10px; color: var(--t4); }
  .grp[open] > summary.sep { border-bottom: 1px solid var(--ln2); background: var(--fill); }
  .grp[open] > summary.sep::before { content: "▾"; color: var(--ac); }
  .grp > .notes { margin: 10px 12px 0; }
  .grp > .cfg { margin: 8px 12px; }
  .empty { text-align: center; color: var(--t4); padding: 36px 16px 40px; font-size: 12px; }
  .empty i { display: flex; width: 54px; height: 54px; margin: 0 auto 11px; border-radius: 50%;
             align-items: center; justify-content: center; background: var(--fill);
             font-size: 25px; font-style: normal; }
  .secondary { color: var(--t3); font-size: 11px; }
  .bar { height: 5px; border-radius: 999px; background: var(--ln); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 999px; transition: width .35s ease;
           background: linear-gradient(90deg, var(--ok), var(--ok) 60%, rgba(255,255,255,.45)); }
  .bar.nb { margin-top: 8px; }
  .hero { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-bottom: 8px; }
  .hero b { font-size: 15px; font-weight: 600; color: var(--t1); letter-spacing: .3px; }
  .hero .secondary { color: var(--t4); }
  .tally { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }
  .band { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--ln2); }
  .tally .secondary { line-height: 20px; }
  .now .tk { padding: 0; border: 0; background: none; }
  .now .tk:hover { background: none; }
  .card .cfg { margin: 0; }
  .card .grp { margin: 11px -12px -11px; border: 0; border-top: 1px solid var(--ln2);
               border-radius: 0; box-shadow: none; background: none; }
  .card .grp > summary.sep { margin: 0; padding: 8px 12px; font-size: 12px; }
  .card .grp[open] > summary.sep { background: none; }
  .card .grp > .cfg { margin: 0 12px 10px; }
  .tag { display: inline-block; padding: 0 8px; border-radius: 999px; font-size: 11px; line-height: 18px;
         border: 1px solid; font-weight: 500; }
  .tag.success { color: var(--ok); border-color: var(--ok-b); background: var(--ok-s); }
  .tag.primary { color: var(--ac); border-color: var(--ac-b); background: var(--ac-s); }
  .tag.info    { color: var(--t3); border-color: var(--ln); background: var(--fill); }
  .tag.warning { color: var(--wr); border-color: var(--wr-b); background: var(--wr-s); }
  .tag.danger  { color: var(--er); border-color: var(--er-b); background: var(--er-s); }
  .qgrid { display: flex; flex-wrap: wrap; gap: 5px; padding: 9px 12px; flex: none;
           max-height: max(96px, 34%); overflow: auto; border-bottom: 1px solid var(--ln2);
           background: var(--sf); }
  .qn { width: 26px; height: 22px; border-radius: var(--r1); border: 1px solid var(--ln); background: var(--sf);
        font-size: 11px; font-weight: 600; color: var(--t3); transition: transform .12s, box-shadow .15s; }
  .qn:hover { transform: translateY(-1px); box-shadow: var(--sh1); }
  .qn.ok { border-color: var(--ok-b); background: var(--ok-s); color: var(--ok); }
  .qn.warn { border-color: var(--wr-b); background: var(--wr-s); color: var(--wr); }
  .qn.on { background: var(--ac) !important; border-color: var(--ac) !important; color: var(--ink) !important;
           box-shadow: 0 0 0 3px var(--ac-s); }
  .qd { padding: 0 0 11px; background: var(--bg); }
  .qd .q { padding: 11px 12px; background: var(--sf); border-bottom: 1px solid var(--ln2); }
  .qd .q { font-weight: 600; font-size: 13px; line-height: 1.7; color: var(--t1); word-break: break-word; }
  .qd .q img { max-width: 100%; border-radius: var(--r1); }
  .qd .ans { margin: 10px 10px 0; padding: 9px 11px; border-radius: var(--r2); background: var(--sf);
             border: 1px solid var(--ln2); }
  .qd .ans .a { color: var(--ok); font-weight: 600; font-size: 13px; word-break: break-word; margin-top: 6px; }
  .qd .ans details { margin-top: 7px; }
  .qd summary { cursor: pointer; color: var(--wr); font-size: 12px; font-weight: 500; }
  .qd .sim { margin-top: 7px; padding: 7px 9px; background: var(--fill); border: 1px solid var(--ln2);
             border-radius: var(--r1); font-size: 12px; color: var(--t2); word-break: break-word; }
  .tk { display: flex; align-items: center; gap: 10px; padding: 8px 12px; background: var(--sf);
        border-bottom: 1px solid var(--ln2); transition: background .15s; }
  .tk:hover { background: var(--fill); }
  .tk .ico { flex: none; width: 28px; height: 28px; border-radius: var(--r2); background: var(--fill);
             display: flex; align-items: center; justify-content: center; font-size: 15px; }
  .tk .nm { flex: 1; min-width: 0; }
  .tk .nm div { font-size: 12px; line-height: 1.4; color: var(--t1); word-break: break-all; }
  .tk .nm small { color: var(--t3); font-size: 11px; }
  .tk .mk { display: inline-block; margin-right: 5px; padding: 0 5px; border-radius: 4px;
            font-size: 10px; font-style: normal; font-weight: 600; line-height: 15px; vertical-align: 1px;
            background: var(--fill); color: var(--t3); }
  .tk .mk.w { background: var(--wr-s); color: var(--wr); }
  .tk .mk.g { background: var(--ok-s); color: var(--ok); }
  .lg { display: flex; gap: 7px; padding: 4px 12px; font-size: 12px; align-items: baseline;
        background: var(--sf); border-bottom: 1px solid var(--ln2); }
  .lg .t { color: var(--t4); font-family: Consolas, monospace; flex: none; font-size: 11px; }
  .lg .t.dup { visibility: hidden; }
  .lg .m { flex: 1; word-break: break-all; }
  .lg .c { color: var(--t3); font-size: 11px; flex: none; }
  .lg.warn { box-shadow: inset 2px 0 0 var(--wr); }
  .lg.warn .m { color: var(--wr); }
  .lg.error { box-shadow: inset 2px 0 0 var(--er); background: var(--er-s); }
  .lg.error .m { color: var(--er); font-weight: 500; }
  .msg { display: flex; margin: 9px 12px; }
  .msg .bb { max-width: 86%; padding: 8px 12px; border-radius: var(--r3); font-size: 13px; line-height: 1.65;
             background: var(--sf); border: 1px solid var(--ln2); box-shadow: var(--sh1);
             color: var(--t2); border-top-left-radius: 3px; word-break: break-word; }
  .msg.me { justify-content: flex-end; }
  .msg.me .bb { background: var(--ac); color: var(--ink); border-color: transparent;
                border-top-left-radius: var(--r3); border-top-right-radius: 3px; }
  .msg.sys { justify-content: center; }
  .msg.sys .bb { background: none; border: 0; box-shadow: none; color: var(--t4); font-size: 11px; }
  .ai-in { flex: none; display: flex; gap: 7px; padding: 9px 12px; border-top: 1px solid var(--ln2);
           background: var(--sf); }
  .ai-in input { flex: 1; height: 30px; padding: 0 12px; border: 1px solid var(--ln); border-radius: 999px;
                 background: var(--sf); color: var(--t1); transition: border-color .15s, box-shadow .15s; }
  .ai-in input::placeholder { color: var(--t4); }
  .ai-in input:focus { border-color: var(--ac); box-shadow: 0 0 0 3px var(--ac-s); }
  .ai-in button { width: 30px; height: 30px; flex: none; border-radius: 50%; background: var(--ac);
                  color: var(--ink); font-size: 13px; }
  .ai-in button:hover { background: var(--ac-h); }
  .ai-in button:disabled { background: var(--t4); cursor: not-allowed; }
  .cfg { display: table; margin: 0 10px; }
  .cfgrow { display: table-row; }
  .cfglb { display: table-cell; white-space: nowrap; padding: 5px 14px 5px 0; font-size: 12px;
           color: var(--t2); vertical-align: middle; width: 100%; }
  .cfgin { display: table-cell; padding: 5px 0; vertical-align: middle; white-space: nowrap;
           text-align: right; }
  .cfglb, .cfgin { border-bottom: 1px solid var(--ln2); }
  .cfgrow:last-child .cfglb, .cfgrow:last-child .cfgin { border-bottom: none; }
  .cfgrow:hover .cfglb, .cfgrow:hover .cfgin { background: var(--fill); }
  .cfgrow:hover .cfglb { color: var(--t1); }
  .cfgin .in { text-align: left; }
  .cfgin .sw { margin-left: auto; }
  .in { height: 27px; padding: 0 9px; border: 1px solid var(--ln); border-radius: var(--r1); font-size: 12px;
        background: var(--sf); color: var(--t1); min-width: 132px;
        transition: border-color .15s, box-shadow .15s; }
  .in::placeholder { color: var(--t4); }
  .in:hover { border-color: var(--t4); }
  .in:focus { border-color: var(--ac); box-shadow: 0 0 0 3px var(--ac-s); }
  input.in[type=number] { width: 78px; min-width: 0; }
  .cfgin .un { color: var(--t3); font-size: 11px; margin-left: 6px; }
  .cfgrow.hide { display: none !important; }
  .sw { width: 38px; height: 20px; border-radius: 999px; background: var(--ln); position: relative;
        transition: background .22s; display: block; box-shadow: inset 0 1px 2px rgba(16,24,40,.1); }
  .sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
               border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(16,24,40,.35);
               transition: transform .22s cubic-bezier(.34,1.56,.64,1); }
  .sw.on { background: var(--ok); }
  .sw.on::after { transform: translateX(18px); }
  .foot { flex: none; padding: 7px 12px; border-top: 1px solid var(--er-b); text-align: center;
          background: var(--er-s); }
  .foot button { color: var(--er); font-weight: 600; font-size: 12px; padding: 2px 10px;
                 border-radius: var(--r1); }
  .foot button:hover { background: var(--sf); }
  .author { flex: none; display: flex; align-items: center; gap: 10px; padding: 9px 12px;
            border-top: 1px solid var(--ln2); background: linear-gradient(180deg, var(--sf), var(--bg)); }
  .author .qr { width: 46px; height: 46px; border-radius: 50%; border: 2px solid var(--sf); flex: none;
                box-shadow: var(--sh2); cursor: pointer; transition: transform .25s; }
  .author .qr:hover { transform: scale(1.09); }
  .author .who { flex: 1; min-width: 0; font-size: 11px; color: var(--t3); line-height: 1.65; }
  .author .who b { color: var(--t1); font-size: 12px; }
  .author .who .pill { display: inline-block; padding: 0 6px; margin-left: 6px; border-radius: 999px;
                       background: var(--ac-s); border: 1px solid var(--ac-b); color: var(--ac);
                       font-size: 9px; font-weight: 600; vertical-align: 1px; }
  .qq { user-select: text; color: var(--ac); font-weight: 600; }
  .about .big { display: block; width: 152px; margin: 12px auto 6px; border-radius: var(--r3);
                box-shadow: var(--sh2); }
  .about p { margin-bottom: 6px; font-size: 12px; color: var(--t2); line-height: 1.8; }
  .about .quote { margin: 9px 0; padding: 8px 11px; border-left: 3px solid var(--wr);
                  border-radius: 0 var(--r2) var(--r2) 0; color: var(--wr); font-size: 12px;
                  background: var(--wr-s); }
  .btn { height: 28px; padding: 0 14px; border-radius: var(--r1); border: 1px solid var(--ln);
         background: var(--sf); font-size: 12px; font-weight: 500; color: var(--t2);
         transition: border-color .15s, color .15s, background .15s; }
  .btn:hover { border-color: var(--ac); color: var(--ac); background: var(--ac-s); }
  .btn.main { background: var(--ac); border-color: var(--ac); color: var(--ink); }
  .btn.main:hover { background: var(--ac-h); border-color: var(--ac-h); color: var(--ink); }
  .btnrow { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .ai-test { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 0 2px; }
  .ai-test-msg { flex: 1 1 100%; font-size: 12px; line-height: 1.6; color: var(--t3);
                 word-break: break-all; white-space: normal; }
  .ai-test-msg.ok { color: var(--ok); }
  .ai-test-msg.err { color: var(--er); }
  .ai-qr { display: flex; flex-direction: column; gap: 6px; padding: 4px 0 8px; }
  .ai-qr-tip { font-size: 12px; color: var(--t3); line-height: 1.6; }
  .ai-qr-img { width: 150px; height: 150px; border-radius: var(--r2); align-self: flex-start; }
  .toast { position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 50;
           display: flex; flex-direction: column; gap: 6px; align-items: center; pointer-events: none; }
  .toast > div { padding: 7px 14px; border-radius: 999px; font-size: 12px; font-weight: 500;
                 background: var(--ok-s); color: var(--ok); border: 1px solid var(--ok-b);
                 box-shadow: var(--sh2); animation: pop .2s ease-out; }
  .toast > div.error { background: var(--er-s); color: var(--er); border-color: var(--er-b); }
  .toast > div.info  { background: var(--fill); color: var(--t3); border-color: var(--ln); }
  @keyframes pop { from { opacity: 0; transform: translateY(-8px) scale(.96) } }
  @keyframes fade { from { opacity: 0 } }
  .mask { position: absolute; inset: 0; background: rgba(16,24,40,.45); z-index: 60; display: flex;
          align-items: center; justify-content: center; animation: fade .16s ease-out; }
  .dlg { width: 86%; max-height: 84%; display: flex; flex-direction: column; background: var(--sf);
         border-radius: var(--r3); overflow: hidden; box-shadow: var(--sh3); animation: pop .2s ease-out; }
  .dlg > .dh { flex: none; padding: 11px 14px; border-bottom: 1px solid var(--ln2); font-weight: 600;
               color: var(--t1); }
  .dlg > .dc { flex: 1; overflow: auto; padding: 13px 14px; font-size: 13px; line-height: 1.75; }
  .dlg > .dc img { display: block; max-width: 100%; margin: 0 auto; border-radius: var(--r2); }
  .dlg > .df { flex: none; display: flex; gap: 8px; justify-content: flex-end; padding: 10px 14px;
               border-top: 1px solid var(--ln2); background: var(--bg); }
  .tipbox { position: fixed; z-index: 99; max-width: 240px; padding: 6px 9px; border-radius: var(--r2);
            background: rgba(16,24,40,.95); color: #fff; font-size: 11px; line-height: 1.6;
            white-space: pre-line; pointer-events: none; display: none; box-shadow: var(--sh2); }
  @media (prefers-reduced-motion: reduce) {
      * { animation-duration: .01ms !important; animation-iteration-count: 1 !important;
          transition-duration: .01ms !important; }
  }
  `;

  function buildPanel(root,{choose,panel,guard,state,save,options,busy}){
    const st={rows:[],cur:-1,chat:[],aiLoading:false};
    const el=id=>root.getElementById(id);
    const box=root.querySelector('.box'),main=root.querySelector('main');
    root.prepend(h('style',null,PANEL_CSS));
    const elDot = h("span", { id:"runDot",class: "dot" });
    const elPg = h("span", { id:"badge",class: "pg" });
    // 顶栏状态文字只显示「正在做什么」（setTip 填），不再轮播 TIPS —— 那几条小贴士
    // 第 85 轮挪进了 ⓘ 弹窗（openAbout），顶栏和关于两处不再重复。开机先留空，
    // 一开工就被 setTip 填上。
    const elTip = h("span", { id:"compactNote",class: "tp" }, "");
    const elRun = h("button", { id:"holdTab", class:"run-btn" }, "暂停");
    const icon = (glyph, tipText, onclick, cls) =>
        h("button", { class: "ic" + (cls ? " " + cls : ""), title:tipText, onclick: onclick }, glyph);

    const bVis = icon("—", "最小化", null);
    const elHead = h("header", { class: "head" }, [
        h("div", { class: "brand" }, [h("b", {id:"logo"}, "⬢"), h("span", { class: "name" }, "六边形战士"), elDot]),
        h("div", { class: "stat" }, [elPg, elTip]),
        h("div", { class: "acts" }, [elRun]),
        h("div", { class: "vis" }, [
            icon("ⓘ", "关于六边形", ()=>choose("设置")),
            bVis,
            h("button",{id:"dismiss",class:"ic danger",title:"本页隐藏"}, "×")
        ])
    ]);
    const PAGES = [
        { key: "stat", label: "总览" }, { key: "prog", label: "进度" },
        { key: "log", label: "日志" }, { key: "ai", label: "AI" },
        { key: "set", label: "设置" }
    ];

    bVis.id='fold';
    const elTabs=h('nav',{class:'tabs'});
    const tabs={};
    PAGES.forEach(p=>{
      const b=tabs[p.key]=h('button',{class:'tab',onclick:()=>choose(p.key==='stat'&&state()?.task?'任务':p.label)},p.label);
      elTabs.append(b);
    });
    box.prepend(elHead,elTabs);
    const aiPane=h('section',{hidden:true});
    aiPane.dataset.part="AI";
    main.append(aiPane);
    let activeView='',prev='',lastTask='';
    const history=new Map();
    const elAiScroll = h("div", { class: "scroll" });
    const elAiIn = h("input", { placeholder: "输入题目或粘贴内容…", onkeydown: e => {
        if (e.key === "Enter" && !e.isComposing) sendAi();
    } });
    const elAiSend = h("button", { tip: "发送", onclick: () => sendAi() }, "➤");
    function pushChat(role, content) {
        st.chat.push({ role: role, content: content });
        elAiScroll.appendChild(h("div", { class: "msg " + (role === "user" ? "me" : role === "system" ? "sys" : "") },
            h("div", { class: "bb" }, String(content))));
        elAiScroll.scrollTop = elAiScroll.scrollHeight;
    }
    function setAiLoading(v) {
        st.aiLoading = !!v;
        elAiSend.disabled = st.aiLoading;
        elAiSend.textContent = st.aiLoading ? "…" : "➤";
    }

    elAiIn.maxLength=6000;
    elAiIn.setAttribute('aria-label','手动提问');
    elAiSend.setAttribute('aria-label','发送问题');

    async function sendAi(){
      const body=elAiIn.value.trim(),s=state();
      if(!body||!s||st.aiLoading||s.restriction||s.held)return;
      const view=s.view;
      setAiLoading(true);pushChat('user',body);elAiIn.value='';
      try{
        const text=await panel('assistant',{body,view});
        if(view===state()?.view)pushChat('assistant',text);
      }catch(err){if(view===state()?.view)pushChat('system',err.message);}
      finally{setAiLoading(false);}
    }
    const clear=()=>{st.chat=[];elAiScroll.replaceChildren();};
    aiPane.append(h('div',{class:'title'},[h('b',null,'AI 智能助手'),h('button',{class:'link',onclick:clear},'清空对话')]),
      h('p',null,'只发送你在这里输入的内容。每次单独提问，按所选接口计费。'),elAiScroll,
      h('div',{class:'ai-in'},[elAiIn,elAiSend]),h('button',{class:'link',onclick:guard(options)},'连接与密钥'));
    const record=h('section',{id:'answerHistory',hidden:true});
    const grid=h('div',{class:'hex-grid'}),detail=h('div',{class:'entry'});
    record.append(h('div',{class:'title'},'答题记录'),grid,detail);
    el('progress').parentElement.prepend(record);
    function paintQnum(row, i) {
        if (i === undefined) i = st.rows.indexOf(row);
        row.btn.className = "qn"
            + (row.style === "warning-row" ? " warn" : row.style === "success-row" ? " ok" : "")
            + (i === st.cur ? " on" : "");
    }

    function selectRow(i){
      st.cur=i;
      st.rows.forEach((row,j)=>paintQnum(row,j));
      const row=st.rows[i];
      detail.replaceChildren();
      if(!row){detail.textContent='等待本页题目';return;}
      detail.append(h('div',null,row.q.body),h('b',null,row.q.answer||'等待处理'),
        h('small',null,row.q.filled?'页面已核对':row.q.reason||row.q.source||''));
    }
    function records(rows){
      const key=JSON.stringify(rows.map(q=>[q.ref,q.position,q.body,q.answer,q.filled,q.usable]));
      if(key===prev)return;
      prev=key;
      rows.forEach(q=>{
        const id=JSON.stringify([q.frame,q.position,q.ordinal,q.body]);
        history.set(id,q);
        if(history.size>150)history.delete(history.keys().next().value);
      });
      grid.replaceChildren();
      st.rows=Array.from(history.values(),(q,i)=>{
        const row={q,btn:h('button',{onclick:()=>selectRow(i)},String(q.position||i+1)),
          style:!q.answer?'':q.usable&&q.filled!==false?'success-row':'warning-row'};
        row.btn.title=q.body.split('\n')[0].slice(0,100);grid.appendChild(row.btn);
        return row;
      });
      selectRow(st.rows.length-1);
    }
    const quick=h('div',{id:'quickControls',class:'card'});
    el('prefs').parentNode.insertBefore(quick,el('prefs'));
    const intro=h('p',null,'原版 AI 六边形 7.51.73 · WNT · MIT  /  本地合并版 '+chrome.runtime.getManifest().version);
    el('prefs').after(intro);
    const fast=h('button',{id:'continueMode',class:'link',onclick:guard(async()=>{
      const s=state();if(!['work','exam'].includes(s?.task)||s.held||s.restriction||busy())return;
      const exam=s.task==='exam';
      await save({[exam?'examAuto':'autoAnswer']:true,[exam?'examFill':'workFill']:true,advanceQuestion:true});
      choose('任务');
    })},'本页开启连续答题');
    fast.title='本标签页自动解答、填入选择题并翻到下一题。不会开启交卷或更改主观题设置。';
    const hint=h('small',null,'按所选接口计费，开启后将自动填入选择题并翻页。交卷设置不变。');
    const fastBox=h('div',{id:'continuous',hidden:true},[fast,hint]);
    el('taskInfo').after(fastBox);
    function sync(s,tab,rows){
      const task=s.task||'';
      if(activeView!==s.view||lastTask!==task){
        activeView=s.view;lastTask=task;
        history.clear();clear();prev='';st.cur=-1;st.rows=[];elAiIn.value='';
        quick.replaceChildren();
        const fields=task==='exam'?[['examAuto','自动开始答题'],['examFill','填入选择题'],['examText','填入主观题']]:
          task==='work'?[['autoAnswer','自动开始答题'],['workFill','填入选择题'],['workText','填入主观题']]:
          task==='qa'?[['qaAuto','自动生成回答草稿']]:[];
        if(['exam','work'].includes(task))fields.push(['advanceQuestion','填入后切下一题'],['failSkip','答不出就跳过']);
        quick.hidden=!fields.length;
        for(const [name,label] of fields){
          const b=h('input',{type:'checkbox',name,role:'switch',onchange:guard(async()=>{
            b.disabled=true;
            try{await save({[name]:b.checked});}finally{b.disabled=false;}
          })});
          quick.append(h('label',null,[label,b]));
        }
      }
      for(const b of quick.querySelectorAll('input'))if(!b.disabled)b.checked=s.config[b.name];
      const policy=KF.policy(s.config,task);
      const blocked=!!(s.held||s.restriction);
      fastBox.hidden=!['work','exam'].includes(task)||blocked||s.manual||busy()||policy.fill&&policy.auto&&s.config.advanceQuestion;
      elAiIn.disabled=blocked;
      if(!st.aiLoading)elAiSend.disabled=blocked;
      elDot.classList.toggle('run',!blocked&&(!!s.running||!!task&&busy()));
      elRun.classList.toggle('off',!!s.held);
      record.hidden=!task;
      el('items').hidden=el('progress').hidden=!!task;
      if(task)records(rows);
      for(const p of PAGES)tabs[p.key].classList.toggle('on',p.label===tab||p.key==='stat'&&tab==='任务');
    }
    return {sync};
  }
  globalThis.KFHexPanel={buildPanel};
})();
