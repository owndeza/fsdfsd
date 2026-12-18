// Worker-compatible interface; actual Worker lives in an extension offscreen document.
export class EngineClient {
  constructor(fallback=false) {
    this.job=crypto.randomUUID();this.closed=false;
    this.listener=message=>{
      if(this.closed||message?.target!=='engine-client'||message.job!==this.job)return;
      if(message.error)this.onerror?.({...message,message:message.error,preventDefault(){}});
      else this.onmessage?.({data:message.data});
    };
    chrome.runtime.onMessage.addListener(this.listener);
    this.ready=this.request('start',{fallback});
    this.ready.catch(error=>this.report(error));
  }
  async request(op,data={}) {
    const response=await chrome.runtime.sendMessage({target:'engine-gateway',job:this.job,op,...data});
    if(!response)throw Error('Engine gateway did not respond. Reload the extension and page.');
    if(response.error)throw Error(response.error);
    return response;
  }
  report(error) {if(!this.closed)this.onerror?.({message:error.message,stage:'engine-bridge',preventDefault(){}});}
  postMessage(command) {this.ready.then(()=>{if(!this.closed)return this.request('command',{command});}).catch(error=>this.report(error));}
  terminate() {
    if(this.closed)return;this.closed=true;chrome.runtime.onMessage.removeListener(this.listener);
    this.ready.then(()=>this.request('terminate')).catch(()=>{});
  }
}
