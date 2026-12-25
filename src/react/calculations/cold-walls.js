import clipping from 'polygon-clipping';
import { partitionFrameMembers } from './partition-cutting.js';

// MAT-111. One outside skin. Keep every opening and sloping edge in the
// actual sheet geometry, including disconnected pieces from one blank.
export const OSB_WIDTH=1250, OSB_LENGTH=2500, OSB_THICKNESS=12, FRAME_DEPTH=150;
export const COLD_WALL_DEPTH=FRAME_DEPTH+OSB_THICKNESS;
export function coldSheets(surface) {
  const sheets=[];
  for(let x=0;x<surface.width;x+=OSB_WIDTH){
    for(let y=0;y<surface.height;y+=OSB_LENGTH){
      const right=x+OSB_WIDTH,top=y+OSB_LENGTH;
      const shapes=clipping.intersection(surface.geometry,[[[x,y],[right,y],[right,top],[x,top],[x,y]]]);
      if(shapes.length)sheets.push({id:surface.id+'-ОСБ-'+(sheets.length+1),x,y,shapes});
    }
  }
  return sheets;
}

export function coldFrameMembers(surface,settings){
  const topProfile=surface.topProfile||[[0,surface.heightStart],[surface.width,surface.heightEnd]];
  const sheetJoints=[];
  for(let x=OSB_WIDTH;x<surface.width-25;x+=OSB_WIDTH)sheetJoints.push(x);
  // Share the same studs, plates, sills and headers with the frame editor.
  const boards=partitionFrameMembers({...surface,topProfile,sheetJoints},{...settings,bearingEdgeBoard:false,partitionBracing:false});
  return boards.map(board=>({...board,coldFrame:true,source:'Каркас наружной стены',
    material:board.material.replaceAll('перегородки','наружной стены')}));
}
