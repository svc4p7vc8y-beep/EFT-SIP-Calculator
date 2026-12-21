import { estimateWatermark } from '../data/estimate-watermark.js';

export const estimatePaperStyle = { '--estimate-mark': 'url("' + estimateWatermark + '")' };

// Clip each overlay to its content. Keep the letterhead and controls clear.
// jsPDF reuses the same transparent PNG object for all pages via its alias.
export function markEstimatePage(pdf, bands, imageBounds) {
  const {left = 10, width = 190} = imageBounds || {};
  if (!bands?.length || !(width > 0)) return;
  pdf.saveGraphicsState();
  for (const [start,end] of bands) pdf.rect(left,start,width,end-start,null);
  pdf.clip().discardPath();
  const top = bands[0][0];
  const tileWidth = Math.min(62, width);
  const tileHeight = tileWidth * 78 / 62;
  const bottom = bands.at(-1)[1];
  // The first logo is centred at 40% × 25% of the staggered tile.
  let startX = left+2, startY = top;
  if (imageBounds) {
    startX = left+width/2-tileWidth*.4;
    startY = top+(bottom-top)/2-tileHeight*.25;
    startX -= Math.ceil((startX-left)/tileWidth)*tileWidth;
    startY -= Math.ceil((startY-top)/tileHeight)*tileHeight;
  }
  for (let y=startY; y<bottom; y+=tileHeight) {
    for (let x=startX; x<left+width; x+=tileWidth)
      pdf.addImage(estimateWatermark,'PNG',x,y,tileWidth,tileHeight,'eft-estimate-mark','FAST');
  }
  pdf.restoreGraphicsState();
}
