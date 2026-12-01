import {calculateProject} from './estimate-engine.js';
import {calculateProductionCutting} from './production-cutting.js';
import {productionScene} from './production-scene.js';
import {FACADE_SIDES,projectHouseFacade} from './house-elevations.js';
self.onmessage=({data:project})=>{
 try{const report=calculateProductionCutting(project,calculateProject(project)),scene=productionScene(report,project,{includePlatforms:true});self.postMessage({facades:Object.fromEntries(FACADE_SIDES.map(([id])=>[id,projectHouseFacade(scene,id)]))});}
 catch(error){self.postMessage({error:error.message||'Не удалось построить фасады'});}
};
