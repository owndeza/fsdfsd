// Original Stockfish files remain unchanged. Forward asynchronous startup failures.
self.addEventListener('unhandledrejection', event => {
  event.preventDefault();
  self.postMessage({type:'engine-error',message:String(event.reason?.message || event.reason || 'Engine startup failed')});
});
try {
  importScripts(new URL(location.search.includes('mode=asm')?'stockfish-19-asm.js':'stockfish-19-lite-single.js',location.href).href);
} catch(error) {
  self.postMessage({type:'engine-error',message:error.message});
}
