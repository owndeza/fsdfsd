const jobs=new Map();
function emit(job,data) {chrome.runtime.sendMessage({target:'engine-client',job,...data}).catch(()=>{});}
function terminate(job) {const state=jobs.get(job);if(state){clearTimeout(state.timer);state.worker.terminate();jobs.delete(job);}}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.target!=='engine-host'||sender.id!==chrome.runtime.id)return;
  const {job,op}=message;
  try {
    if(op==='start') {
      terminate(job);
      const base=chrome.runtime.getURL('vendor/engine-worker.js');
      const url=base+(message.fallback?'?mode=asm':'#'+encodeURIComponent(chrome.runtime.getURL('vendor/stockfish-19-lite-single.wasm')));
      const worker=new Worker(url);
      const timer=setTimeout(()=>{terminate(job);emit(job,{error:'Engine host: job timed out after 45 seconds'});},45000);
      jobs.set(job,{worker,timer});
      worker.onmessage=event=>emit(job,{data:event.data});
      worker.onerror=event=>{
        event.preventDefault();
        emit(job,{error:event.message||'Worker emitted an error without a message',filename:event.filename||url,line:event.lineno||0,stage:'offscreen-worker'});
      };
      respond({ok:true,stage:'offscreen-worker-created'});return;
    }
    if(op==='terminate') {terminate(job);respond({ok:true});return;}
    if(op==='command') {
      const state=jobs.get(job);if(!state)throw Error('Engine job is no longer active');
      if(typeof message.command!=='string'||message.command.length>4096)throw Error('Invalid engine command');
      state.worker.postMessage(message.command);respond({ok:true});return;
    }
    throw Error('Unknown engine operation');
  } catch(error) {respond({error:error.message});}
});
