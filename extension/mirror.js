export function squareAt(row, col, flipped=false) {
  return String.fromCharCode(97+(flipped?7-col:col)) + (flipped?row+1:8-row);
}
export function squarePoint(square, flipped=false) {
  const file=square.charCodeAt(0)-97, rank=Number(square[1])-1;
  return [(flipped?7-file:file)*100+50,(flipped?rank:7-rank)*100+50];
}
const glyphs={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
export function renderMirror(container, signature, flipped=false) {
  const pieces=new Map(signature.split(',').filter(Boolean).map(entry=>entry.split(':')));
  const fragment=document.createDocumentFragment();
  for(let row=0;row<8;row++)for(let col=0;col<8;col++) {
    const square=squareAt(row,col,flipped), piece=pieces.get(square), cell=document.createElement('div');
    cell.className='mini-square '+((row+col)%2?'dark':'light');cell.dataset.square=square;
    if(piece) {
      const symbol=document.createElement('span');symbol.className='mini-piece '+(piece[0]==='w'?'white':'black');
      symbol.textContent=glyphs[piece[1]]||'';symbol.dataset.piece=piece;cell.append(symbol);
      cell.setAttribute('aria-label',square+' '+piece);
    }
    if(col===0 || row===7) {
      const coord=document.createElement('span');coord.className='mini-coordinate';
      coord.textContent=(col===0?square[1]:'')+(row===7?square[0]:'');cell.append(coord);
    }
    fragment.append(cell);
  }
  container.replaceChildren(fragment);
}
