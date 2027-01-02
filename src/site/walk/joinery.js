import {miniatureRoof} from './miniature.js';
// Study coordinates are fixed across the entire shot, including the return trip.
export const screen={x:836,y:505.23,scale:.433};
export const cup={x:686.7,y:604.7,scale:.396};
export function writeStudy(r,img){
 // Keep the full perspective of the walnut top, bevel, legs and woven seat.
 // Detail pieces are registered independently to their contact points on it.
 function detail(x,y,u,v,sx,sy,outline){
   r.save();r.translate(x,y);r.scale(sx,sy);r.translate(-u,-v);
   r.imageSmoothingQuality='high';
   r.clip(new Path2D(outline));
   r.drawImage(img.desk,0,0);r.restore()
 }
 // Brushed metal foot and upright share the screen centre line.
 detail(screen.x,632.9,837,721,.451,.354,
   'M 684 712 L 694 683 Q 695 679 703 679 L 973 682 L 991 713 L 989 721 L 687 721 Z');
 detail(screen.x,621.6,838,689,.549,.38,
   'M 784 616 H 892 V 689 H 784 Z');
 detail(screen.x,screen.y,836,409,screen.scale,screen.scale,
   'M 475 204 H 1196 Q 1205 204 1205 213 V 608 Q 1205 617 1196 617 H 475 Q 466 617 466 608 V 213 Q 466 204 475 204 Z');
 // Retain the contact shadows of the lamp and cup in the master plate.
 detail(616.4,630.5,287,708,.422,.418,
   'M 254 518 C 254 511 322 511 322 518 C 314 546 324 547 336 559 C 369 586 359 654 332 696 L 330 705 Q 285 713 244 705 L 242 696 C 214 655 204 591 238 559 C 252 546 263 546 254 518 Z');
 detail(613,545.7,291,496,.423,.43,
   'M 167 486 L 218 330 C 218 325 362 325 363 330 L 415 485 Q 419 496 290 496 Q 165 497 167 486 Z');
 detail(cup.x,640.7,421,742,.417,.426,
   'M 377 656 C 377 647 465 647 465 656 C 465 718 460 737 448 739 Q 420 745 394 739 C 379 731 377 694 377 656 Z');
 // Leather pad and peripherals are on the horizontal plane.
 detail(858.2,668,880,869,.37,.234,
   'M 484 858 L 527 734 Q 529 728 544 728 L 1162 728 Q 1172 728 1178 735 L 1277 858 Q 1280 869 1268 869 L 494 869 Q 482 869 484 858 Z');
 miniatureRoof(r);
}