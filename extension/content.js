(() => {
  const adapter=globalThis.WorldChessBoardAdapter;
  let blitz=false,blitzSide='w',attempted=null;
  const extensionOrigin = 'chrome-extension://' + chrome.runtime.id;
  const token = crypto.randomUUID();
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;right:16px;bottom:16px;width:320px;height:430px;z-index:2147483647;display:none;';
  const shadow = host.attachShadow({mode:'closed'});
  const style=document.createElement('style');
  style.textContent=':host{box-sizing:border-box;max-width:calc(100vw - 16px)}.bar{height:32px;min-height:32px;display:flex;align-items:center;gap:6px;padding:0 8px;background:#24382e;border:1px solid #526b5c;border-bottom:0;border-radius:12px 12px 0 0;font:11px system-ui;color:#c5d8cc;cursor:grab;user-select:none;touch-action:none}.bar.dragging{cursor:grabbing}.bar.pinned{cursor:default}.label{flex:1}button{font:inherit;color:inherit;background:transparent;border:1px solid #5b7666;border-radius:5px;padding:3px 6px;cursor:pointer}button:hover{background:#37513f}button:focus-visible{outline:2px solid #b7f4aa}';
  const bar=document.createElement('div');bar.className='bar';bar.setAttribute('aria-label','Перемещение панели');
  const label=document.createElement('span');label.className='label';label.textContent='⠿ Перетащи панель';
  const pin=document.createElement('button');pin.type='button';
  const resetPosition=document.createElement('button');resetPosition.type='button';resetPosition.textContent='↺';resetPosition.title='Вернуть панель в правый нижний угол';resetPosition.setAttribute('aria-label',resetPosition.title);
  bar.append(label,pin,resetPosition);shadow.append(style,bar);
  const frame = document.createElement('iframe');
  frame.src = chrome.runtime.getURL('panel.html') + '#' + token;
  frame.style.cssText = 'display:block;box-sizing:border-box;width:100%;flex:1;min-height:0;border:1px solid #526b5c;border-radius:0 0 12px 12px;box-shadow:0 12px 40px #0008;background:#17221f;';
  frame.title = 'Stockfish 19'; shadow.append(frame); document.documentElement.append(host);
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483646;';
  svg.innerHTML = '<defs><marker id="sf-tip" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 Z" fill="#a7f371"/></marker></defs><line stroke="#a7f371" stroke-opacity=".9" stroke-width="9" stroke-linecap="round" marker-end="url(#sf-tip)"/>';
  document.documentElement.append(svg);
  const line = svg.querySelector('line');
  let layout={x:null,y:null,pinned:false},drag=null,contentHeight=398;
  host.style.flexDirection='column';
  function positionPanel() {
    host.style.width=Math.max(120,Math.min(320,innerWidth-16))+'px';
    host.style.height=Math.max(96,Math.min(contentHeight+32,innerHeight-16))+'px';
    if(Number.isFinite(layout.x)&&Number.isFinite(layout.y)) {
      host.style.right='auto';host.style.bottom='auto';
      host.style.left=Math.max(8,Math.min(layout.x,innerWidth-parseFloat(host.style.width)-8))+'px';
      host.style.top=Math.max(8,Math.min(layout.y,innerHeight-parseFloat(host.style.height)-8))+'px';
    }else{host.style.left='auto';host.style.top='auto';host.style.right='16px';host.style.bottom='16px';}
    bar.classList.toggle('pinned',layout.pinned);pin.textContent=layout.pinned?'🔒 Закреплено':'Закрепить';
    pin.setAttribute('aria-pressed',String(layout.pinned));pin.title=layout.pinned?'Разрешить перемещение панели':'Запретить перемещение панели';
    label.textContent=layout.pinned?'Панель закреплена':'⠿ Перетащи панель';
  }
  function saveLayout(){chrome.storage.local.set({panelLayout:layout});}
  function finishDrag(event) {
    if(!drag||event.pointerId!==drag.id)return;
    drag=null;bar.classList.remove('dragging');if(bar.hasPointerCapture(event.pointerId))bar.releasePointerCapture(event.pointerId);saveLayout();
  }
  bar.addEventListener('pointerdown',event=>{
    if(layout.pinned||event.button!==0||event.target.closest('button'))return;
    const rect=host.getBoundingClientRect();drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top};
    bar.setPointerCapture(event.pointerId);bar.classList.add('dragging');event.preventDefault();
  });
  bar.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    layout.x=drag.left+event.clientX-drag.x;layout.y=drag.top+event.clientY-drag.y;positionPanel();
  });
  bar.addEventListener('pointerup',finishDrag);bar.addEventListener('pointercancel',finishDrag);
  bar.addEventListener('lostpointercapture',event=>{if(drag)finishDrag(event);});
  pin.addEventListener('click',()=>{layout.pinned=!layout.pinned;positionPanel();saveLayout();});
  resetPosition.addEventListener('click',()=>{layout={x:null,y:null,pinned:false};positionPanel();saveLayout();});
  window.addEventListener('resize',positionPanel);
  positionPanel();
  let enabled = false, showArrow = true, ready = false, board = null, current = '', pending = '', stableAt = 0, move = null, context = location.pathname, lastFlipped = null,recovering=false,lastSent=0;
  // World Chess is read directly from its Light DOM; no debugger/clipboard bridge.
  function send(data) { if (ready || data?.type==='board') frame.contentWindow.postMessage({...data,token}, '*'); }
  function clear() { move = null; line.style.display = 'none'; }
  chrome.storage.local.get({enabled:true,settings:{showArrow:true},panelLayout:{}}).then(v => {
    enabled=v.enabled;showArrow=v.settings.showArrow!==false&&!v.settings.streamer;
    blitz=!!v.settings.blitz;blitzSide=v.settings.blitzSide==='b'?'b':'w';
    layout={x:Number.isFinite(v.panelLayout.x)?v.panelLayout.x:null,y:Number.isFinite(v.panelLayout.y)?v.panelLayout.y:null,pinned:!!v.panelLayout.pinned};positionPanel();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if(area!=='local')return;
    if(changes.enabled) {enabled=changes.enabled.newValue;clear();current='';send({type:'reset'});}
    if(changes.settings) {const settings=changes.settings.newValue||{};showArrow=settings.showArrow!==false&&!settings.streamer;blitz=!!settings.blitz;blitzSide=settings.blitzSide==='b'?'b':'w';draw();}
    if(changes.panelLayout&&!drag) {const value=changes.panelLayout.newValue||{};layout={x:Number.isFinite(value.x)?value.x:null,y:Number.isFinite(value.y)?value.y:null,pinned:!!value.pinned};positionPanel();}
  });
  window.addEventListener('message', e => {
    if(e.source !== frame.contentWindow || e.data?.token !== token) return;
    if(e.data.type === 'ready') {
      chrome.runtime.sendMessage({target:'tracker-state',op:'load'}).then(result=>{
        ready=true;send({type:'saved-state',state:result?.state});current='';
      }).catch(()=>{ready=true;current='';});
    }
    if(e.data.type === 'save-state')chrome.runtime.sendMessage({target:'tracker-state',op:'save',state:e.data.state}).then(result=>{if(result?.error)console.warn('Chess Assistant state:',result.error);}).catch(error=>console.warn('Chess Assistant state:',error.message));
    if(e.data.type === 'move' && enabled && pending === current && e.data.board === current) {move=e.data.move; draw();}
    if(e.data.type === 'clear') clear();
    if(e.data.type === 'autoplay')performMove(e.data);
    if(e.data.type === 'recover') {recovering=true;clear();}
    if(e.data.type === 'synced') recovering=false;
    if(e.data.type === 'size' && Number.isFinite(e.data.height)) {contentHeight=Math.max(148,e.data.height);positionPanel();}
  });
  function draw() {
    if(!enabled || !move || !board?.isConnected || board===document.body) return clear();
    if(!showArrow) {line.style.display='none';return;}
    const rect = board.getBoundingClientRect();
    const flipped = adapter.isFlipped(board);
    const point = square => {const f=square.charCodeAt(0)-97,r=Number(square[1])-1;return [rect.left+(flipped?7-f:f)*rect.width/8+rect.width/16,rect.top+(flipped?r:7-r)*rect.height/8+rect.height/16];};
    const a=point(move.slice(0,2)),b=point(move.slice(2,4));
    ['x1','y1','x2','y2'].forEach((key,i)=>line.setAttribute(key,[...a,...b][i])); line.style.display='';
  }
  let lastFen=null;
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if(message?.type!=='validate-autoplay')return;
    respond({ok:enabled&&blitz&&document.visibilityState==='visible'&&document.hasFocus()&&message.board===current&&adapter.readBoard(board)===current});
  });
  async function performMove(data) {
    if(!enabled||!blitz||data.turn!==blitzSide||!board?.isConnected||data.board!==current||pending!==current||adapter.readBoard(board)!==current||attempted===current||!document.hasFocus()||document.visibilityState!=='visible')return;
    if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(data.move))return;
    const flipped=adapter.isFlipped(board),rect=board.getBoundingClientRect();
    const from=data.move.slice(0,2),to=data.move.slice(2,4);
    const source=current.split(',').find(p=>p.startsWith(from+':'));
    if(!source||source.split(':')[1][0]!==blitzSide)return;
    attempted=current;
    const point=square=>{const f=square.charCodeAt(0)-97,r=Number(square[1])-1;return {x:rect.left+((flipped?7-f:f)+.5)*rect.width/8,y:rect.top+((flipped?r:7-r)+.5)*rect.height/8};};
    try {
      const result=await chrome.runtime.sendMessage({target:'trusted-input',points:[point(from),point(to)],board:current,move:data.move});
      if(!result?.ok){send({type:'autoplay-result',message:'Blitz: '+(result?.error||'нет ответа от ввода')});return;}
    }catch(error){send({type:'autoplay-result',message:'Blitz: '+error.message});return;}
    if(data.move[4]) {
      const role={q:'queen',r:'rook',b:'bishop',n:'knight'}[data.move[4]];
      setTimeout(()=>{if(!enabled||!blitz)return;const code={queen:'q',rook:'r',bishop:'b',knight:'n'}[role];const piece=document.querySelector('.promotion-window .piece.'+blitzSide+code+', .promotion-piece.'+blitzSide+code);piece?.click();},50);
    }
    setTimeout(()=>{
      if(adapter.readBoard(board)===data.board)send({type:'autoplay-result',message:'Blitz: сайт не подтвердил ход. Выполни ход вручную.'});
      else send({type:'autoplay-result',message:'Blitz: доска обновилась после команды хода.'});
    },700);
  }
  setInterval(() => {
    const found = adapter.findBoard();
    const nextContext=location.pathname;
    if(nextContext !== context) {context=nextContext;current='';pending='';recovering=false;clear();send({type:'reset'});}
    const resolvedBoard=found||document.body;
    if(resolvedBoard !== board) {board=resolvedBoard;current='';pending='';clear();send({type:'suspend'});}
    host.style.display=enabled?'flex':'none';
    if(!enabled || !board) {clear();return;}
    const value=adapter.readBoard(board),fen=adapter.readFen();
    if(value !== pending) {pending=value;stableAt=Date.now();clear();if(value&&value!==attempted)attempted=null;}
    const flipped=adapter.isFlipped(board);
    if(ready && flipped!==lastFlipped) {lastFlipped=flipped;send({type:'view',flipped});}
    if(value && Date.now()-stableAt>300 && (value!==current||fen!==lastFen||(recovering&&Date.now()-lastSent>1000))) {current=value;lastFen=fen;lastSent=Date.now();send({type:'board',board:value,flipped,moves:adapter.readMoves(),fen});}
    draw();
  },150);
  window.addEventListener('pagehide',()=>send({type:'pause'}));
})();

