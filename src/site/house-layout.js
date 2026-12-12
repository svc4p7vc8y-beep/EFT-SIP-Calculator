export const layoutPresets = {
  auto: { label:'Подобрать по площади' },
  blank: { label:'Только коробка' },
  one: { label:'1 спальня', top:['Кухня-гостиная','Санузел','Техкомната'], bottom:['Спальня','Гардеробная'] },
  two: { label:'2 спальни', top:['Кухня-гостиная','Санузел','Техкомната'], bottom:['Спальня 1','Спальня 2'] },
  three: { label:'3 спальни', top:['Кухня-гостиная','Санузел','Техкомната'], bottom:['Спальня 1','Спальня 2','Спальня 3'] },
};

export const layoutArrangements = {
  auto:'Автоматически',
  compact:'Кухня-гостиная с торца',
  gallery:'Кухня-гостиная вверху плана',
  front:'Кухня-гостиная внизу плана',
};

const clamp = (value,min,max) => Math.max(min,Math.min(max,value));

export function resolveHouseLayout(footprint, preset, arrangement) {
  if (!footprint || preset === 'blank') return {preset:'blank',arrangement:'gallery'};
  return {
    preset: preset === 'auto' ? footprint.area < 70 ? 'one' : footprint.area < 105 ? 'two' : 'three' : preset,
    arrangement: arrangement !== 'auto' ? arrangement
      : footprint.area < 70 || footprint.length >= 1.75*footprint.width ? 'compact' : 'gallery',
  };
}

export function generateHouseLayout(footprint, preset, positions = {}, names = {}, options = {}) {
  const rules = resolveHouseLayout(footprint,preset,options.arrangement ?? 'auto');
  const template = layoutPresets[rules.preset];
  if (!template.top) return { rooms:[], elements:[], handles:[] };
  const {length,width,height,points,extensionDepth,extensionLength} = footprint;
  const compact = rules.arrangement === 'compact';
  const front = rules.arrangement === 'front';
  const serviceRooms = template.top.filter(label => (options.utility !== false || label !== 'Техкомната') && (!compact || label !== 'Кухня-гостиная'));
  const topRooms = front ? template.bottom : serviceRooms;
  const lowerRooms = front ? serviceRooms : template.bottom;
  const serviceRow = front ? 'bottom' : 'top';
  const minRoom = 950;
  const livingLimit = length - Math.max(topRooms.length,lowerRooms.length)*minRoom;
  const livingEnd = compact ? Math.round(clamp((positions.living ?? .33)*length,1050,livingLimit)) : 0;
  const minRoomDepth = 950;
  const minHall = 950;
  const hallTop = Math.round(clamp((positions.hallTop ?? .42)*width,minRoomDepth,width-minHall-minRoomDepth));
  const hallBottom = Math.round(clamp((positions.hallBottom ?? .59)*width,hallTop+minHall,width-minRoomDepth));
  const rooms = [];
  const handles = [];
  const elements = [];

  function room(id,label,x1,y1,x2,y2) {
    const value = {id,label:names[id] ?? label,x1,y1,x2,y2,area:(x2-x1)*(y2-y1)/1e6};
    rooms.push(value);
    return value;
  }
  function partition(id,start,end,handle) {
    elements.push({id,type:'partition',start,end});
    if (handle) handles.push({id,start,end,...handle});
  }
  function opening(id,type,wallId,offset,width,height,sill=0) {
    elements.push({id,type,wallId,offset:Math.round(offset),width,height,sill});
  }
  const doorHeight = Math.min(2050,height-150);
  const windowHeight = Math.min(1150,height-1050);
  const windowSill = 850;

  partition('hallTop',[livingEnd,hallTop],[length,hallTop],{ axis:1,span:width,min:minRoomDepth,max:hallBottom-minHall,label:'Верхняя стена холла' });
  partition('hallBottom',[livingEnd,hallBottom],[length,hallBottom],{ axis:1,span:width,min:hallTop+minHall,max:width-minRoomDepth,label:'Нижняя стена холла' });
  room('hall','Холл',livingEnd,hallTop,length,hallBottom);

  // Match openings to exterior edges by coordinate, including segmented façades.
  function exteriorOpening(id,type,axis,fixed,min,max,preferredWidth) {
    let best;
    points.forEach((a,index) => {
      const b = points[(index+1)%points.length];
      if (a[1-axis] !== fixed || b[1-axis] !== fixed) return;
      const start = Math.max(min,Math.min(a[axis],b[axis]));
      const end = Math.min(max,Math.max(a[axis],b[axis]));
      if (end-start <= (best?.end-best?.start || 0)) return;
      best = {a,b,index,start,end};
    });
    if (!best || best.end-best.start < 760) return;
    const w = Math.min(preferredWidth,best.end-best.start-160);
    const center = (best.start+best.end)/2;
    opening(id,type,`outer-${best.index}`,Math.abs(center-best.a[axis])-w/2,w,type==='window'?windowHeight:doorHeight,type==='window'?windowSill:0);
  }

  const bottomRooms = [];
  if (compact) {
    const living = room('living','Кухня-гостиная',0,0,livingEnd,width);
    bottomRooms.push(living);
    partition('living',[livingEnd,0],[livingEnd,width],{axis:0,span:length,min:1050,max:livingLimit,label:'Стена кухни-гостиной'});
    opening('door-living','interior','living',(hallTop+hallBottom-850)/2,850,doorHeight);
    if (!['Санузел','Техкомната','Гардеробная'].includes(living.label)) exteriorOpening('window-living','window',0,0,0,livingEnd,1400);
  }
  for (const [row,labels,y1,y2,hallWall,facade] of [
    ['top',topRooms,0,hallTop,'hallTop',0],
    ['bottom',lowerRooms,hallBottom,width,'hallBottom',width],
  ]) {
    let previous = livingEnd;
    labels.forEach((label,index) => {
      const id = `${row}-${index}`;
      const boundary = index === labels.length-1 ? length : Math.round(clamp(
        positions[id] === undefined
          ? livingEnd + (length-livingEnd)*(!compact && row===serviceRow && labels.length===3 ? [.55,.77][index] : (index+1)/labels.length)
          : positions[id]*length,
        previous+minRoom,length-(labels.length-index-1)*minRoom,
      ));
      const placed = room(id,label,previous,y1,boundary,y2);
      if (row === 'bottom') bottomRooms.push(placed);
      if (boundary < length) partition(id,[boundary,y1],[boundary,y2],{
        axis:0,span:length,min:previous+minRoom,max:undefined,
      });
      const w = Math.min(850,boundary-previous-150);
      opening(`door-${id}`,'interior',hallWall,(previous+boundary-w)/2-livingEnd,w,doorHeight);
      if (!['Санузел','Техкомната','Гардеробная'].includes(placed.label)) {
        exteriorOpening(`window-${id}`,'window',0,facade,previous,boundary,1400);
      }
      previous = boundary;
    });
    const rowHandles = handles.filter(handle => handle.id.startsWith(`${row}-`));
    rowHandles.forEach((handle,index) => { handle.max = (rowHandles[index+1]?.start[0] ?? length)-minRoom; });
  }
  exteriorOpening('entrance','entrance',1,0,hallTop,hallBottom,900);

  if (extensionDepth) {
    const extensionBottom = width+extensionDepth;
    const start = Math.min(...points.filter(([,y])=>y===extensionBottom).map(([x])=>x));
    const end = start+extensionLength;
    const placed = room('extension','Кабинет',start,width,end,extensionBottom);
    partition('extension',[start,width],[end,width]);
    const connections = bottomRooms.map(({x1,x2}) => [Math.max(x1,start),Math.min(x2,end)])
      .sort(([a,b],[c,d]) => (d-c)-(b-a));
    const [a,b] = connections[0];
    const doorWidth = Math.min(850,b-a-100);
    opening('door-extension','interior','extension',(a+b-doorWidth)/2-start,doorWidth,doorHeight);
    if (!['Санузел','Техкомната','Гардеробная'].includes(placed.label)) {
      exteriorOpening('window-extension','window',0,extensionBottom,start,end,1400);
    }
  }
  return { rooms, elements, handles };
}
