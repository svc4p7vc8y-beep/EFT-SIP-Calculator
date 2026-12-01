import {projectOpeningDimensions} from './opening-dimensions.js';
import {calculateProject} from './estimate-engine.js';
import {calculateProductionCutting} from './production-cutting.js';
import {productionScene} from './production-scene.js';
import {FACADE_SIDES,projectHouseFacade} from './house-elevations.js';
self.onmessage=({data:project})=>{
 try{const openingData=projectOpeningDimensions(project);let facades={},facadeError='';try{const report=calculateProductionCutting(project,calculateProject(project)),scene=productionScene(report,project,{includePlatforms:true});facades=Object.fromEntries(FACADE_SIDES.map(([id])=>[id,projectHouseFacade(scene,id)]));}catch(error){facadeError=error.message||'Ошибка построения фасадов';}self.postMessage({facades,openingData,facadeError});}
 catch(error){self.postMessage({error:error.message||'Не удалось построить фасады'});}
};
