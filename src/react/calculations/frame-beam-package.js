export const beamBoardCountLabel=count=>`${count} ${count===1?'доска':count<=4?'доски':'досок'}`;
const numeric=(value,fallback='')=>value!==''&&value!=null&&Number.isFinite(Number(value))?Number(value):fallback;
export function normalizeBeamPackage(raw={},member={}) {
 raw=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 const section=String(member.packageProfile||member.profile||'45×145').split(/[×xх]/).map(Number);
 // Freeze the visible v425 automatic result, not its unused manual fallback.
 const count=raw.mode==='auto'?numeric(member.packageCount,numeric(raw.manualCount,2)):numeric(raw.manualCount,numeric(member.packageCount,2));
 return {...raw,mode:'manual',manualCount:count,manualVersion:2,
  boardThicknessMm:numeric(raw.boardThicknessMm,section[0]||45),boardDepthMm:numeric(raw.boardDepthMm,section[1]||145),
  boardOrientation:raw.boardOrientation==='flat'?'flat':'edge',stackAxis:raw.stackAxis==='height'?'height':'width',
  finish:raw.finish==='planed'?'planed':raw.finish==='project'||member.beamPackage?'project':'planed'};
}
export function beamPackageSection(raw,member={}) {
 const c=normalizeBeamPackage(raw,member),width=c.boardOrientation==='flat'?c.boardDepthMm:c.boardThicknessMm,depth=c.boardOrientation==='flat'?c.boardThicknessMm:c.boardDepthMm;
 return {settings:c,boardWidth:width,boardHeight:depth,width:width*(c.stackAxis==='width'?c.manualCount:1),height:depth*(c.stackAxis==='height'?c.manualCount:1)};
}
export function frameBeamPackageReport(member,raw=member.beamPackage||{}) {
 const section=beamPackageSection(raw,member),c=section.settings;
 for(const [key,label] of [['boardThicknessMm','Толщина доски'],['boardDepthMm','Ширина доски']])if(!(c[key]>=10&&c[key]<=1000))return {status:'invalid',message:`${label}: допустимо от 10 до 1000 мм.`,settings:c};
 if(!Number.isInteger(c.manualCount)||c.manualCount<1||c.manualCount>8)return {status:'invalid',message:'В пакете допустимо от 1 до 8 целых досок.',settings:c};
 return {status:'manual',settings:c,count:c.manualCount,section,message:'Количество и сечение заданы вручную.'};
}
export function applyFrameBeamPackage(member,raw=member.beamPackage||{}) {
 const report=frameBeamPackageReport(member,raw),c=report.settings;if(report.status==='invalid')throw new Error(report.message);
 const {width,height}=report.section,packageProfile=`${c.boardThicknessMm}×${c.boardDepthMm}`;
 const changed=member.packageProfile&&member.packageProfile!==packageProfile||member.beamPackage&&normalizeBeamPackage(member.beamPackage,member).finish!==c.finish;
 return {...member,beamPackage:c,packageCount:c.manualCount,packageProfile,packagePricing:'board',profile:`${width}×${height}`,name:`Балка из досок · ${beamBoardCountLabel(c.manualCount)}`,...(changed?{estimateCatalogId:''}:{})};
}
// Display rotation never changes the actual purchased board section.
export function beamPackagePlies(member) {
 const c=beamPackageSection(member.beamPackage,member),dx=member.b[0]-member.a[0],dy=member.b[1]-member.a[1],L=Math.hypot(dx,dy)||1;
 return Array.from({length:c.settings.manualCount},(_,i)=>{const t=i-(c.settings.manualCount-1)/2,offset=c.settings.stackAxis==='height'?[0,0,t*c.boardHeight]:[-dy/L*t*c.boardWidth,dx/L*t*c.boardWidth,0];return {...member,profile:`${c.boardWidth}×${c.boardHeight}`,flat:false,a:member.a.map((v,j)=>v+offset[j]),b:member.b.map((v,j)=>v+offset[j]),packageIndex:i};});
}
