import {fire,smoke} from './atmosphere.js';

const draw={fire:fire(),smoke:smoke()};
// ImageData is cloned here so the worker can reuse its buffers next time.
self.onmessage=({data:{kind,time}})=>{
 self.postMessage({kind,pixels:draw[kind](time)});
};
