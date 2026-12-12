import React from 'react';

const ink = '#193b50';
const blue = '#d4e8f2';
const timber = '#efba66';
const accent = '#bd4c26';

function symbol(content) {
  return function ProjectSymbol({size=30, className='', ...props}) {
    return <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true"
      fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      className={'project-symbol '+className} {...props}>{content}</svg>;
  };
}

function sheet(name, index) {
  const vector = name === 'selected-symbols';
  const columns = vector ? 6 : 5;
  const rows = vector ? 5 : 4;
  return function SheetSymbol({size=30, className='', ...props}) {
    return <i aria-hidden="true" className={'project-symbol '+className} {...props} style={{
      width:size, height:size, backgroundImage:'url("./icons/'+name+(vector?'.svg':'.webp')+'")',
      backgroundSize:columns*100+'% '+rows*100+'%',
      backgroundPosition:index%columns*100/(columns-1)+'% '+Math.floor(index/columns)*100/(rows-1)+'%',
    }}/>;
  };
}
const pick = index => sheet('selected-symbols',index);
const nav = index => sheet('eft-balanced-navigation',index);
const drawing = index => sheet('eft-balanced-actions',index);
const model = index => sheet('eft-balanced-placement',index);

function Pile({x=16, scale=1, y=0}) {
  return <g transform={`translate(${x} ${y}) scale(${scale} 1)`}>
    <path d="M-2 6h4v19l-2 5-2-5Z" fill="#a6c1cf"/>
    <rect x="-6" y="2" width="12" height="4" rx="1" fill={blue}/>
    <path d="M-7 18 7 14M-5.5 22 5.5 19M-4 26 4 24" strokeWidth="2.7"/>
  </g>;
}
const pile = symbol(<Pile/>);
const terrace = symbol(<>
  <path d="M3 11 10 4l7 7v16H3Z" fill={blue}/><path d="m1 12 9-9 9 9" strokeWidth="2.4"/>
  <path d="M6 14h6v7H6Z" fill="white"/>
  <path d="M17 11 30 15v2l-13-3Z" fill={timber}/>
  <path d="M28 17v10M17 22h11m-7 0v5m4-5v5"/>
  <path d="M16 26h14v3H16Z" fill={timber}/>
</>);
const dimension = symbol(<>
  <path d="M3 25V13a10 10 0 0 1 20 0v8l-4 4Z" fill="#fac354" strokeWidth="2"/>
  <circle cx="13" cy="13" r="5.5" fill={ink}/><circle cx="13" cy="13" r="2" fill="white"/>
  <path d="M12 22h17v5H12Z" fill="#fff5cf"/><path d="M16 22v2m4-2v3m4-3v2m5-4v9"/>
</>);
export const navIcons = {
  team:nav(0), mail:nav(1), files:nav(2), plan:pick(0), placement:pick(1), parameters:nav(4),
  piles:pile, cutting:pick(2), roof:pick(3), terrace, openings:pick(4), internal:pick(5),
  delivery:nav(7), price:nav(8), request:nav(9), knowledge:nav(10), 'sip-guide':nav(11), estimate:pick(6),
  sip:symbol(<>
    <path d="M6 5 13 1h12.5v24L18.5 30H6Z" fill={timber}/>
    <path d="M6 5h12.5v25H6Z" fill="#edb96d"/>
    <path d="M18.5 5 25.5 1v24l-7 5Z" fill="#fff3d6"/>
    <path d="M21 7 24 5v18l-3 2Z" fill="#947044" strokeWidth="1"/>
    <path d="m8 10 2-1m3 7 2 1m-7 6 2-1" stroke="#a66b32" strokeWidth="1.4"/>
  </>),
  nodes:symbol(<g transform="rotate(-43 16 16)">
    <path d="M8 3h16v3l-5 5v13l-3 6-3-6V11L8 6Z" fill="#b1c5cd"/>
    <path d="M8 6h16M16 3v3m-5 9 10-3m-10 7 10-3m-10 7 10-3m-8 6 6-2"/>
  </g>),
  engineering:symbol(<>
    <path d="M10 3v8m12-8v8" strokeWidth="3"/>
    <path d="M5 11h22v3h-2a9 9 0 0 1-18 0H5Z" fill={blue}/>
    <path d="M16 23v3q0 4 6 3" strokeWidth="3"/>
  </>),
  external:symbol(<>
    <path d="M4 14 13 6l9 8v14H4Z" fill={blue}/><path d="m2 15 11-10 5 4M4 19h18M4 23h18"/>
    <path d="M9 17h7v11H9Z" fill="white"/>
    <path d="M24 2q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8Z" fill="#ffcf54" stroke="#a46a0b" strokeWidth="1.4"/>
    <path d="M27 20v6m-3-3h6" stroke="#ae740e"/>
  </>),
};
export const toolIcons = {
  select:pick(7), room:pick(8), attachedContour:pick(9), window:pick(10), door:pick(11),
  stairOpening:pick(12), annotation:pick(13), delete:pick(14), pile, terrace, dimension,
  polygon:symbol(<><path d="M7 8 21 4l7 12-8 12-15-5Z" fill="#fff1d6"/>
    {[[7,8],[21,4],[28,16],[20,28],[5,23]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.3" fill="#78a65f"/>)}</>),
  houseContour:symbol(<><path d="M3 8h13V4h13v24H3Z" strokeWidth="2.7"/><path d="M16 8v20M3 17h13m0-4h13m-6 0v8h6"/></>),
  wall:symbol(<><path d="M3 5h26v22H3Z" strokeWidth="2.4"/><path d="M16 5v22" stroke={accent} strokeWidth="2.6"/>
    <circle cx="16" cy="5" r="2.7" fill={accent} stroke="white"/><circle cx="16" cy="27" r="2.7" fill={accent} stroke="white"/></>),
  gap:symbol(<><path d="M2 9 11 6v17l-9 3Zm19-2 9-3v17l-9 3Z" fill={timber}/><path d="M8 8v15M24 7v15" strokeWidth="1.1"/>
    <path d="m18 6-4 10h5l-5 10" stroke="#d33130" strokeWidth="2.6"/></>),
  guide:symbol(<><path d="M16 2v28M2 16h28" stroke="#d03932" strokeWidth="2.2" strokeDasharray="3 3"/>
    <circle cx="16" cy="16" r="4.4" fill="#53aa5a" stroke="#25733a"/></>),
  foundationGrid:symbol(<><path d="M3 5h26M3 12h26M6 3v12M16 3v12M26 3v12" stroke="#598797"/>
    {[6,16,26].map(x=><g key={x} transform="translate(0 12) scale(1 0.63)"><Pile x={x} scale={0.6}/></g>)}</>),
  pileRow:symbol(<>{[6,16,26].map(x=><Pile key={x} x={x} scale={0.6}/>)}</>),
  bindingLine:symbol(<><Pile x={7} scale={0.76}/><Pile x={25} scale={0.76}/><path d="M2 2h28v6H2Z" fill={timber}/></>),
  porch:symbol(<><path d="M3 3h11v25H3Z" fill="#a4d4ed"/><path d="M14 14h5v5h5v5h5v4H14Z" fill={timber}/><path d="M14 19h5m-5 5h10"/></>),
};
export const placementIcons = {
  all:pick(15), living:pick(16), kitchen:pick(17), bathroom:pick(18), storage:pick(19),
  'kitchen-appliances':pick(20), laundry:pick(21), climate:pick(22), engineering:pick(23),
  'electric-points':pick(24), lighting:pick(25), facade:pick(26), 'electrical-panel':pick(27),
};
export const viewIcons = {
  drawing:drawing(0), plan:nav(14), section:drawing(2), starter:drawing(3),
  roofproject:pick(28), cover:drawing(1), edit:drawing(5),
};
export const modelIcons = {solid:model(16), frame:model(17), transparent:model(18), layers:model(19)};
