import { Tracker } from './tracker.js';
import { renderMirror, squarePoint } from './mirror.js';
import { EngineClient } from './engine-client.js';
const token = location.hash.slice(1), tracker = new Tracker();
const $ = s => document.querySelector(s);
let board='', worker=null, generation=0, startTimer, searchTimer;
const defaults={showArrow:true,side:'both',depth:16,timeMs:15000,compact:false,streamer:false,miniBoard:false,blitz:false,blitzSide:'w'};
let settings={...defaults};
let flipped=false, currentMove=null;
let recovering=false,suspended=false;
const send = data => parent.postMessage({...data,token}, '*');
const status = text => {$('#status').textContent=text;};
const diagnostics=[`Extension ${chrome.runtime.getManifest().version}`,`Engine host: offscreen document`];
function diagnostic(text) {diagnostics.push(text);$('#diagnostics').textContent=diagnostics.slice(-12).join('\n');}
diagnostic('Ожидание запуска');
function saveTracking(){send({type:'save-state',state:tracker.exportState()});}
function clear() { send({type:'clear'}); currentMove=null;drawMiniArrow();$('#move').textContent='—'; $('#details').textContent=''; }
function drawMiniArrow() {
  const line=$('#mini-line');line.toggleAttribute('hidden',!currentMove);
  for(const cell of document.querySelectorAll('.mini-square'))cell.classList.toggle('recommended',!!currentMove && (cell.dataset.square===currentMove.slice(0,2)||cell.dataset.square===currentMove.slice(2,4)));
  if(!currentMove)return;
  const coords=[...squarePoint(currentMove.slice(0,2),flipped),...squarePoint(currentMove.slice(2,4),flipped)];
  ['x1','y1','x2','y2'].forEach((key,i)=>line.setAttribute(key,coords[i]));
}
function updateMirror() {
  $('#mirror-section').hidden=!(settings.miniBoard||settings.streamer);
  $('#orientation-label').textContent=flipped?'Чёрные снизу':'Белые снизу';
  renderMirror($('#mini-squares'),board,flipped);drawMiniArrow();
}
function stop() { generation++; clearTimeout(startTimer); clearTimeout(searchTimer); worker?.terminate(); worker=null; }
function analyze(useFallback=false) {
  stop(); clear();
  $('#retry').hidden=true;
  if(!tracker.game) return;
  if(settings.side!=='both' && settings.side!==tracker.game.turn() && !(settings.blitz&&settings.blitzSide===tracker.game.turn())) {status(`Ход ${tracker.game.turn()==='w'?'белых':'чёрных'} · подсказки для этой стороны выключены`);return;}
  if(tracker.game.isGameOver()) {status('Позиция завершена');return;}
  const id=generation, fen=tracker.game.fen(), turn=tracker.game.turn();
  const depth=settings.depth;
  const engineFile=useFallback?'stockfish-19-asm.js':'stockfish-19-lite-single.js';
  $('#engine-label').textContent=useFallback?'LOCAL · ASM':'LOCAL · LITE';
  status(useFallback?'Резервный Stockfish 19 · анализ…':'Stockfish 19 · анализ…');
  // A fresh worker prevents an old position's queued UCI output from drawing a stale arrow.
  function fail(reason) {
    if(id!==generation)return;
    diagnostic(`${engineFile}: ${reason}`);
    console.error('Stockfish worker:',engineFile,reason);
    if(!useFallback) {analyze(true);return;}
    stop();clear();status('Ошибка движка: '+reason);$('#retry').hidden=false;
  }
  diagnostic(`Запуск ${engineFile} через engine-gateway`);
  try {worker=new EngineClient(useFallback);}catch(error){fail(error.message);return;}
  startTimer=setTimeout(()=>fail('Превышено время запуска. Проверь файлы расширения.'),20000);
  worker.onerror=event=>{event.preventDefault();diagnostic(`${event.stage||'worker'} ${event.filename||''}:${event.line||0}`);fail(event.message||'Worker завершился без сообщения об ошибке.');};
  worker.onmessage=e=>{
    if(id===generation && e.data?.type==='engine-error') {fail(e.data.message);return;}
    if(id!==generation || typeof e.data!=='string') return;
    const text=e.data;
    if(text==='uciok') {diagnostic(`${engineFile}: UCI ready`);worker.postMessage('setoption name Hash value 32');worker.postMessage('isready');}
    if(text==='readyok') {clearTimeout(startTimer);worker.postMessage(`position fen ${fen}`);worker.postMessage(`go depth ${settings.blitz?12:depth} movetime ${settings.blitz?100:settings.timeMs}`);searchTimer=setTimeout(()=>{if(id===generation)worker?.postMessage('stop');},(settings.blitz?100:settings.timeMs)+1000);}
    if(text.startsWith('info depth') && /\bpv\b/.test(text)) {
      const match=text.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/), d=text.match(/\bdepth (\d+)/), score=text.match(/\bscore (cp|mate) (-?\d+)/);
      if(match) show(match[1]);
      if(score) {const value=Number(score[2])*(turn==='w'?1:-1);$('#details').textContent=`Глубина ${d?.[1]||'?'} · Оценка белых: ${score[1]==='mate'?'мат '+value:(value/100).toFixed(2)}`;}
    }
    if(text.startsWith('bestmove')) {clearTimeout(searchTimer);const m=text.split(' ')[1];if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)){show(m);if(settings.blitz&&turn===settings.blitzSide)send({type:'autoplay',move:m,board,turn});}status(`Ход ${turn==='w'?'белых':'чёрных'} · анализ завершён`);worker?.terminate();worker=null;}
  };
  worker.postMessage('uci');
}
function show(uci) {
  const names={p:'пешка',n:'конь',b:'слон',r:'ладья',q:'ферзь',k:'король'};
  const piece=tracker.game.get(uci.slice(0,2));
  if(!piece) return;
  currentMove=uci;drawMiniArrow();
  $('#move').textContent=`${uci.slice(0,2)} → ${uci.slice(2,4)}${uci[4]?' = '+uci[4].toUpperCase():''}`;
  status(`${piece.color==='w'?'Белые':'Чёрные'} · ${names[piece.type]}`);
  send({type:'move',move:uci,board});
}
window.addEventListener('message',e=>{
  if(e.source!==parent || e.data?.token!==token) return;
  if(e.data.type==='autoplay-result'){status(e.data.message);diagnostic(e.data.message);}
  if(e.data.type==='saved-state' && tracker.restoreState(e.data.state))diagnostic('Позиция восстановлена после перезагрузки вкладки');
  if(e.data.type==='reset') {stop();clear();board='';recovering=false;suspended=false;tracker.reset();updateMirror();status('Ожидание позиции');}
  if(e.data.type==='suspend') {stop();clear();suspended=true;}
  if(e.data.type==='pause') {stop();clear();}
  if(e.data.type==='view') {flipped=!!e.data.flipped;updateMirror();}
  if(e.data.type==='board') {
    const changed=board!==e.data.board;board=e.data.board;
    flipped=!!e.data.flipped;if(changed)currentMove=null;updateMirror();
    try {
      const updated=tracker.update(board,e.data.moves||[],e.data.fen);
      if(updated||recovering||suspended||(!currentMove&&!worker)){diagnostic(`Позиция: ${tracker.recovery}`);recovering=false;suspended=false;send({type:'synced'});saveTracking();analyze();}
    }catch(error){stop();clear();recovering=true;status('Восстанавливаю позицию автоматически… Можно продолжать игру.');diagnostic(error.message);send({type:'recover'});}
  }
});
$('#apply').addEventListener('click',()=>{try{tracker.setFen($('#fen').value.trim(),board);saveTracking();analyze();}catch(error){status(error.message);}});
function applySettings() {
  for(const key of Object.keys(defaults)) {const el=$('#'+key);if(el.type==='checkbox')el.checked=settings[key];else el.value=settings[key];}
  document.documentElement.classList.toggle('compact',settings.compact);
  $('#showArrow').disabled=settings.streamer;
  $('#miniBoard').disabled=settings.streamer;
  $('#streamer-note').hidden=!settings.streamer;
  updateMirror();
}
for(const key of Object.keys(defaults)) $('#'+key).addEventListener('change',async()=>{
  const el=$('#'+key);settings[key]=el.type==='checkbox'?el.checked:(typeof defaults[key]==='number'?Number(el.value):el.value);
  applySettings();await chrome.storage.local.set({settings});
  if(['side','depth','timeMs','blitz','blitzSide'].includes(key) && tracker.game && tracker.last===board)analyze();
});
$('#defaults').addEventListener('click',async()=>{settings={...defaults};applySettings();await chrome.storage.local.set({settings});if(tracker.game && tracker.last===board)analyze();});
$('#retry').addEventListener('click',()=>{if(tracker.game && tracker.last===board)analyze();});
window.addEventListener('pagehide',stop);
new ResizeObserver(()=>send({type:'size',height:document.body.scrollHeight+4})).observe(document.body);
const stored=await chrome.storage.local.get({settings:defaults});settings={...defaults,...stored.settings};applySettings();
status('Подключаюсь к текущей позиции…');send({type:'ready'});

