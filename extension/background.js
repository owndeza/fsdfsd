importScripts('debug-input.js');
let creating;
const worldAttached=new Set();
async function worldState(tabId){
  if(!Number.isInteger(tabId)) return {moves:[]};
  try { if(!worldAttached.has(tabId)){ try{await chrome.debugger.attach({tabId},'1.3');}catch(e){if(!String(e.message||e).includes('Another debugger'))throw e;} worldAttached.add(tabId); } } catch(e){return {error:e.message};}
  try {
    const expression=`(()=>{const moves=Array.from(document.querySelectorAll('button[id^="move_"]')).map((b,i)=>{const m=b.id.match(/^move_(\\d+)_/);return {ply:m?Number(m[1])+1:i+1,san:(b.getAttribute('data-san')||b.textContent||'').replace(/\\s/g,'').replace(/[!?]/g,'').replace(/0/g,'O')}}).filter(x=>x.san);const seen=new Set(),pieces=[];const walk=root=>{if(!root||seen.has(root))return;seen.add(root);for(const e of root.querySelectorAll?root.querySelectorAll('*'):[]){const cs=[...e.classList||[]];const raw=e.getAttribute?.('data-piece')||e.getAttribute?.('data-role')||'';const pt=cs.find(x=>/^[wb][kqrbnp]$/.test(x))||(raw.match(/^[wb][kqrbnp]$/)||[])[0];const rawSq=e.getAttribute?.('data-square')||e.getAttribute?.('data-position')||'';const sq=(cs.find(x=>/^square-[1-8][1-8]$/.test(x))||rawSq.match(/[1-8][1-8]$/)||[])[0];if(pt&&sq){const d=sq.match(/[1-8][1-8]$/)[0];pieces.push([String.fromCharCode(96+Number(d[0]))+d[1],pt])}if(e.shadowRoot)walk(e.shadowRoot)}};walk(document);const board=[...new Map(pieces)].sort().map(x=>x[0]+':'+x[1]).join(',');return {moves,board:board.includes('wk')&&board.includes('bk')?board:''}})()`;
    const out=await chrome.debugger.sendCommand({tabId},'Runtime.evaluate',{expression,returnByValue:true});
    const value=out?.result?.value||{};
    return {moves:value.moves||[],board:value.board||''};
  } catch(e){return {error:e.message};}
}
chrome.tabs.onRemoved.addListener(tabId=>worldAttached.delete(tabId));
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.target!=='worldchess-state')return;
  if(sender.id!==chrome.runtime.id||!/^https:\/\/(www\.)?worldchess\.com\//.test(sender.url||'')||!Number.isInteger(sender.tab?.id)){respond({error:'Unexpected world client: '+sender.url});return;}
  worldState(sender.tab.id).then(respond); return true;
});
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.target!=='tracker-state')return;
  if(sender.id!==chrome.runtime.id||!/^https:\/\/(www\.)?(chess\.com|worldchess\.com)\//.test(sender.url||'')||!Number.isInteger(sender.tab?.id)){respond({error:'Unexpected tracker client: '+sender.url+' / '+sender.tab?.id});return;}
  const key='tracker-tab-'+sender.tab.id;
  const task=message.op==='save'&&message.state&&JSON.stringify(message.state).length<200000
    ?chrome.storage.session.set({[key]:message.state}).then(()=>({ok:true}))
    :chrome.storage.session.get(key).then(value=>({state:value[key]||null}));
  task.then(respond,error=>respond({error:error.message}));return true;
});
chrome.tabs.onRemoved.addListener(tabId=>chrome.storage.session.remove('tracker-tab-'+tabId));
async function ensureEngineHost() {
  const url=chrome.runtime.getURL('engine-host.html');
  if((await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[url]})).length)return;
  if(!creating)creating=chrome.offscreen.createDocument({url:'engine-host.html',reasons:['WORKERS'],justification:'Run the packaged local chess engine in the extension context.'}).finally(()=>{creating=null;});
  await creating;
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.target!=='engine-gateway'||sender.id!==chrome.runtime.id)return;
  if(!sender.url?.startsWith(chrome.runtime.getURL('panel.html'))) {respond({error:'Unexpected engine client'});return;}
  (async()=>{
    await ensureEngineHost();
    return await chrome.runtime.sendMessage({...message,target:'engine-host'});
  })().then(result=>respond(result||{ok:true}),error=>respond({error:error.message}));
  return true;
});

