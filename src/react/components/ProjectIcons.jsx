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
// Keep the plan layer toolbar independent of the section navigation.
export const navIcons = { plan:pick(0), roof:pick(3) };
export const toolIcons = {
  select:pick(7), room:pick(8), attachedContour:pick(9), window:pick(10), door:pick(11),
  stairOpening:pick(12), annotation:pick(13), delete:pick(14), pile, terrace, dimension,
  polygon:symbol(<><path d="M7 8 21 4l7 12-8 12-15-5Z" fill="#fff1d6"/>
    {[[7,8],[21,4],[28,16],[20,28],[5,23]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.3" fill="#78a65f"/>)}</>),
  houseContour:symbol(<><path className="house-outline-icon" d="M3 8h13V4h13v24H3Z" stroke="#dc2828" strokeWidth="2.9"/><path d="M16 8v20M3 17h13m0-4h13m-6 0v8h6"/></>),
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
