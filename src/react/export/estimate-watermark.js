import { estimateWatermark } from '../data/estimate-watermark.js';

export const estimatePaperStyle = { '--estimate-mark': 'url("' + estimateWatermark + '")' };

// Clip to text bands. Drawings, photos and the letterhead stay clear.
// jsPDF reuses the same transparent PNG object for all pages via its alias.
export function markEstimatePage(pdf, bands) {
  if (!bands?.length) return;
  pdf.saveGraphicsState();
  for (const [start,end] of bands) pdf.rect(10,start,190,end-start,null);
  pdf.clip().discardPath();
  const top = bands[0][0];
  for (let y=top; y<bands.at(-1)[1]; y+=78) {
    for (let x=12; x<200; x+=62) pdf.addImage(estimateWatermark,'PNG',x,y,62,78,'eft-estimate-mark','FAST');
  }
  pdf.restoreGraphicsState();
}
