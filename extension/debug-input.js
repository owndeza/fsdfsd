const inputJobs=new Set();
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.target!=='trusted-input')return;
  if(sender.id!==chrome.runtime.id||!Number.isInteger(sender.tab?.id)||!/^https:\/\/(www\.)?chess\.com\//.test(sender.url||'')){respond({error:'Недопустимая вкладка ввода'});return;}
  const tabId=sender.tab.id,target={tabId};
  if(message.op==='detach'){chrome.debugger.detach(target).catch(()=>{});respond({ok:true});return;}
  (async()=>{
    if(inputJobs.has(tabId))throw Error('Предыдущий ход ещё выполняется');
    const points=message.points;
    if(!Array.isArray(points)||points.length!==2||points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0))throw Error('Некорректные координаты');
    const state=await chrome.storage.local.get({enabled:false,settings:{}});
    if(!state.enabled||!state.settings.blitz)throw Error('Blitz выключен');
    const tab=await chrome.tabs.get(tabId);if(!tab.active)throw Error('Открой вкладку с доской');
    inputJobs.add(tabId);let attached=false;
    try {
      await chrome.debugger.attach(target,'1.3');attached=true;
      const check=await chrome.tabs.sendMessage(tabId,{type:'validate-autoplay',board:message.board,move:message.move});
      if(!check?.ok)throw Error(check?.error||'Позиция изменилась до выполнения');
      for(const point of points) {
        const current=await chrome.storage.local.get({enabled:false,settings:{}});
        if(!current.enabled||!current.settings.blitz)throw Error('Blitz остановлен');
        await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',buttons:1,clickCount:1});
        await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',buttons:0,clickCount:1});
      }
      return {ok:true};
    } finally {if(attached)await chrome.debugger.detach(target).catch(()=>{});inputJobs.delete(tabId);}
  })().then(respond,error=>respond({error:error.message}));return true;
});
