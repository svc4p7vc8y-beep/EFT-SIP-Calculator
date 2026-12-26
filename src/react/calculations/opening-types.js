// Explicit door types win; old projects may only contain the outer flag.
export function isInteriorDoor(opening) {
  return opening.type === 'door' && (opening.doorType === 'interior' || (!opening.doorType && !opening.outer));
}

// Same floor order as the estimate, including openings on diagonal partitions.
export function interiorDoorOpenings(project) {
  const plans=[project.plan,...(project.upperFloors || []).slice(0,Number(project.meta?.floors)>1?1:0)];
  return plans.flatMap((plan,index)=>(plan.openings||[])
    .filter(o=>isInteriorDoor(o)&&o.include!==false&&o.includeInEstimate!==false)
    .map(opening=>({floor:index+1,opening})));
}
