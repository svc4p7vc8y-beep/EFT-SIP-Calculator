// Screen-space geometry shared by the interactive and printed plans.
export function openingLineGeometry(opening, q, size) {
  const angle = (opening.orientation === 'd' ? Number(opening.angle) || 0 : opening.orientation === 'v' ? 90 : 0) * Math.PI / 180;
  const dx = Math.cos(angle) * size / 2, dy = Math.sin(angle) * size / 2;
  return {x1:q.x-dx,y1:q.y-dy,x2:q.x+dx,y2:q.y+dy};
}
export function diagonalDoorSwing(opening, q, size) {
  const angle = (Number(opening.angle)||0)*Math.PI/180;
  const rotate = (x,y) => [q.x+x*Math.cos(angle)-y*Math.sin(angle),q.y+x*Math.sin(angle)+y*Math.cos(angle)];
  const left=opening.hinge==='left',direction=opening.swing==='out'?-1:1;
  const hinge=rotate(left?-size/2:size/2,0),closed=rotate(left?size/2:-size/2,0),end=rotate(left?-size/2:size/2,direction*size);
  return {leaves:[{x1:hinge[0],y1:hinge[1],x2:end[0],y2:end[1]}],arcs:[`M ${closed.join(' ')} A ${size} ${size} 0 0 ${left===(direction>0)?1:0} ${end.join(' ')}`]};
}
