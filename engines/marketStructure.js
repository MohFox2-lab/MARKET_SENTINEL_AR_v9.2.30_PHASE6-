function _msNum(x){ const n = Number(x); return Number.isFinite(n) ? n : null; }
function _msRound(x){ const n = Number(x); return Number.isFinite(n) ? Number(n.toFixed(2)) : null; }

const marketStructureEngine = {
  extractPeaksAndTroughs(rows, windowSize = 2){
    const peaks = [];
    const troughs = [];
    if(!Array.isArray(rows) || rows.length < (windowSize * 2 + 1)) {
      return { peaks, troughs };
    }

    for(let i = windowSize; i < rows.length - windowSize; i++){
      const curHigh = _msNum(rows[i]?.high);
      const curLow = _msNum(rows[i]?.low);
      if(!Number.isFinite(curHigh) || !Number.isFinite(curLow)) continue;

      let isPeak = true;
      let isTrough = true;

      for(let j = 1; j <= windowSize; j++){
        const prevHigh = _msNum(rows[i-j]?.high);
        const nextHigh = _msNum(rows[i+j]?.high);
        const prevLow = _msNum(rows[i-j]?.low);
        const nextLow = _msNum(rows[i+j]?.low);

        if(!(curHigh > prevHigh && curHigh > nextHigh)) isPeak = false;
        if(!(curLow < prevLow && curLow < nextLow)) isTrough = false;
        if(!isPeak && !isTrough) break;
      }

      if(isPeak) peaks.push({ index: i, price: _msRound(curHigh), date: rows[i]?.date || null });
      if(isTrough) troughs.push({ index: i, price: _msRound(curLow), date: rows[i]?.date || null });
    }

    return { peaks, troughs };
  },

  findNearestPeak(peaks, currentPrice){
    if(!Array.isArray(peaks)) return null;
    return peaks.find(p => Number.isFinite(Number(p?.price)) && Number(p.price) > currentPrice) || null;
  },

  findNearestTrough(troughs, currentPrice){
    if(!Array.isArray(troughs)) return null;
    const below = troughs.filter(t => Number.isFinite(Number(t?.price)) && Number(t.price) < currentPrice);
    if(!below.length) return null;
    return below.sort((a,b) => Math.abs(a.price-currentPrice) - Math.abs(b.price-currentPrice))[0] || null;
  },

  findLatestHigherTrough(troughs){
    if(!Array.isArray(troughs) || troughs.length < 2) return null;
    for(let i = troughs.length - 1; i > 0; i--){
      const curr = troughs[i];
      const prev = troughs[i-1];
      if(Number.isFinite(Number(curr?.price)) && Number.isFinite(Number(prev?.price)) && curr.price > prev.price){
        return curr;
      }
    }
    return null;
  },

  findFailedResistance(peaks, currentPrice){
    if(!Array.isArray(peaks) || !peaks.length) return null;
    const belowOrNear = peaks.filter(p => Number.isFinite(Number(p?.price)) && Number(p.price) <= currentPrice);
    if(!belowOrNear.length) return null;
    return belowOrNear[belowOrNear.length - 1] || null;
  },

  analyze({ rows = [], currentPrice = null, windowSize = 2 } = {}){
    const price = _msNum(currentPrice);
    const { peaks, troughs } = this.extractPeaksAndTroughs(rows, windowSize);

    return {
      status: 'ok',
      peaks,
      troughs,
      nearestPeak: Number.isFinite(price) ? this.findNearestPeak(peaks, price) : null,
      nearestTrough: Number.isFinite(price) ? this.findNearestTrough(troughs, price) : null,
      latestHigherTrough: this.findLatestHigherTrough(troughs),
      failedResistance: Number.isFinite(price) ? this.findFailedResistance(peaks, price) : null
    };
  }
};

window.marketStructureEngine = marketStructureEngine;
window.marketSentinel.marketStructureEngine = marketStructureEngine;