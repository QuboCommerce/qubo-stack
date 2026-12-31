/**
 * Browser expression, for inline scripts that run before first paint: true when
 * the visitor followed a link on this site or went back, false on a first visit
 * or a reload.
 */
export const cameFromSite =
  '(function(){var n=performance.getEntriesByType&&performance.getEntriesByType("navigation")[0],t=n&&n.type,r=document.referrer,s=false;try{s=!!r&&new URL(r).origin===location.origin}catch(e){}return t==="back_forward"||(t!=="reload"&&s)})()';
