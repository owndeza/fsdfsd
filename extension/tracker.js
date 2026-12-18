import { Chess } from './vendor/chess.js';
export function signature(chess) {
  return chess.board().flat().filter(Boolean).map(p => `${p.square}:${p.color}${p.type}`).sort().join(',');
}
export class Tracker {
  constructor() { this.reset(); }
  reset() { this.game=null;this.last=null;this.cache=new Map();this.journal=new Map();this.recovery=null; }
  remember(board,method) {
    this.last=board;this.recovery=method;this.cache.set(board,this.game.fen());
    if(this.cache.size>512)this.cache.delete(this.cache.keys().next().value);
    const history=this.game.history(),parts=this.game.fen().split(' '),ply=(Number(parts[5])-1)*2+(parts[1]==='b'?1:0);
    history.forEach((san,i)=>this.journal.set(ply-history.length+i+1,san));
    return true;
  }
  setFen(fen,board) {
    const game=new Chess(fen);
    if(signature(game)!==board)throw Error('Позиция ещё обновляется. Повтори через секунду.');
    this.game=game;this.remember(board,'fen');
  }
  exportState(){return this.game?{fen:this.game.fen(),last:this.last,journal:[...this.journal]}:null;}
  restoreState(state) {
    if(!state||typeof state.fen!=='string')return false;
    try {const game=new Chess(state.fen);if(signature(game)!==state.last)return false;
      this.reset();this.game=game;this.last=state.last;
      for(const [ply,san]of state.journal||[])if(Number.isInteger(ply)&&ply>0&&typeof san==='string')this.journal.set(ply,san);
      this.cache.set(this.last,game.fen());this.recovery='saved';return true;
    }catch{return false;}
  }
  restoreHistory(board,moves) {
    const merged=new Map(this.journal);
    for(const entry of moves||[])if(Number.isInteger(entry.ply)&&entry.ply>0&&entry.ply<=2000&&typeof entry.san==='string')merged.set(entry.ply,entry.san);
    const game=new Chess();let match=null;
    for(let ply=1;merged.has(ply)&&ply<=2000;ply++) {
      try {game.move(merged.get(ply));}catch{return match;}
      if(signature(game)===board)match={moves:Array.from({length:ply},(_,i)=>merged.get(i+1))};
    }
    return match;
  }
  recoverSkipped(board) {
    const game=this.game,target=new Map(board.split(',').map(p=>p.split(':'))),deadline=Date.now()+250;
    let nodes=0,exhausted=false;
    const mismatch=()=>{const actual=new Map(signature(game).split(',').map(p=>p.split(':')));let diff=0;for(const square of new Set([...actual.keys(),...target.keys()]))if(actual.get(square)!==target.get(square))diff++;return diff;};
    for(const depth of [2,3]) {
      const matches=new Map();
      const visit=(left,path)=>{
        if(++nodes>5000||Date.now()>deadline){exhausted=true;return;}
        if(!left){if(signature(game)===board)matches.set(game.fen().split(' ').slice(0,4).join(' '),path);return;}
        if(mismatch()>left*4)return;
        for(const move of game.moves({verbose:true})) {
          if(left===1&&target.get(move.to)!==move.color+(move.promotion||move.piece))continue;
          game.move(move);visit(left-1,[...path,move]);game.undo();
          if(exhausted||matches.size>1)return;
        }
      };
      visit(depth,[]);
      if(matches.size===1&&!exhausted){for(const move of matches.values().next().value)game.move(move);return true;}
      if(exhausted||matches.size>1)return false;
    }
    return false;
  }
  update(board,moves=[],observedFen=null) {
    if(observedFen)try {
      const observed=new Chess(observedFen);
      if(signature(observed)===board&&(!this.game||this.game.fen()!==observed.fen())){this.game=observed;return this.remember(board,'page-fen');}
    }catch{/* Ignore partial FEN fields while the page is updating. */}
    if(board===this.last&&this.game)return false;
    const start=new Chess();
    if(board===signature(start)){this.reset();this.game=start;return this.remember(board,'start');}
    if(this.game) {
      let found=null;
      for(const move of this.game.moves({verbose:true})) {
        this.game.move(move);if(signature(this.game)===board)found=move;this.game.undo();if(found)break;
      }
      if(found){this.game.move(found);return this.remember(board,'move');}
    }
    const restored=this.restoreHistory(board,moves);
    if(restored){this.game=new Chess();for(const san of restored.moves)this.game.move(san);return this.remember(board,'history');}
    if(this.cache.has(board)){this.game=new Chess(this.cache.get(board));return this.remember(board,'cache');}
    if(this.game&&this.recoverSkipped(board))return this.remember(board,'skipped');
    throw Error('Восстанавливаю позицию автоматически…');
  }
}

