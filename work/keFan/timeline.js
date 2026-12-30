/* Video-relative spans are separate from daily, real-time playback. All spans
   are in integer milliseconds and half-open. No page URL or title is persisted. */
(() => {
  if(globalThis.KFTimeline)return;
  function union(spans,from=0,until=Number.MAX_SAFE_INTEGER){
    const sorted=[];
    for(const span of spans){
      if(!Array.isArray(span)||span.length!==2||!span.every(Number.isFinite))continue;
      const a=Math.max(from,Math.round(span[0])),b=Math.min(until,Math.round(span[1]));
      if(a<b)sorted.push([a,b]);
    }
    sorted.sort((a,b)=>a[0]-b[0]);
    const merged=[];
    for(const [a,b] of sorted){
      const last=merged.at(-1);
      if(last&&last[1]>=a)last[1]=Math.max(last[1],b);
      else merged.push([a,b]);
    }
    return merged;
  }
  function coverage(from,until,observed){
    if(!Number.isFinite(from)||!Number.isFinite(until)||until<=from)return null;
    const spans=union(observed,from,until);
    const span=until-from;
    let head=from,covered=0;
    // Keep the resume point on the contiguous prefix. A forward seek cannot
    // turn the new position into proof of the missing part.
    const tolerance=Math.min(150,span*.025);
    for(const [a,b] of spans){
      covered+=b-a;
      if(a-head<=tolerance)head=b;
    }
    const done=head>=until-tolerance&&covered>=Math.max(span*.97,span-1500);
    return {done,covered,head,spans:spans.slice(0,128)};
  }
  function append(spans,from,until){
    if(!Number.isFinite(from)||!Number.isFinite(until))return;
    const a=Math.round(from),b=Math.round(until);
    if(b<=a)return;
    const prev=spans.at(-1);
    if(prev&&prev[0]<=a&&a<=prev[1])prev[1]=Math.max(b,prev[1]);
    else spans.push([a,b]);
  }
  globalThis.KFTimeline={union,coverage,append};
})();
