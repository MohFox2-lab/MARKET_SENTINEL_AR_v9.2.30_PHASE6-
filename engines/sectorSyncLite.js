const sectorSyncLiteEngine = {
  loadSectorReferences(){
    try { return JSON.parse(localStorage.getItem('MS_SECTOR_REFERENCES') || '{}') || {}; } catch(e){ return {}; }
  },

  computeStockPerformance(rows = []){
    if (!Array.isArray(rows) || rows.length < 2) return null;
    const sorted = rows.slice().sort((a,b)=> new Date(a.date) - new Date(b.date));
    const last = sorted[sorted.length - 1];
    const prev = sorted[sorted.length - 2];
    const look = sorted[Math.max(0, sorted.length - 21)];
    const close = Number(last.close || 0);
    const prevClose = Number(prev.close || 0);
    const lookClose = Number(look.close || 0);
    if (!Number.isFinite(close) || !Number.isFinite(prevClose) || prevClose === 0) return null;
    const dailyChangePct = ((close - prevClose) / prevClose) * 100;
    const periodChangePct = (Number.isFinite(lookClose) && lookClose !== 0)
      ? ((close - lookClose) / lookClose) * 100
      : dailyChangePct;
    return { dailyChangePct, periodChangePct, latestClose: close };
  },

  analyze(input = {}) {
    const symbol = String(input.symbol || '').trim().toUpperCase();
    const context = input.context || {};
    const indicators = input.indicators || {};
    const smartMoney = input.smartMoney || {};
    const heat = input.sectorHeatmap || null;
    const rows = Array.isArray(input.rows) ? input.rows : [];

    const out = {
      status: 'ok',
      sector: heat?.sector || null,
      score: 50,
      scoreAdj: 0,
      state: 'NEUTRAL',
      label: 'محايد',
      reason: 'القطاع غير محدد بعد.',
      details: []
    };

    const close = Number(indicators.close || indicators.currentPrice || indicators.price || 0);
    const sma200 = Number(context.lastSma200 || indicators.sma200 || 0);
    const vwap = Number(indicators.vwap || 0);
    const sectorScore = Number(heat?.scoreAdj || 0);
    const regime = String(context.regime || '').toUpperCase();
    const sm = String(smartMoney.state || '').toUpperCase();

    let stockPositive = false;
    let stockNegative = false;
    if ((sma200 > 0 && close > sma200) || (vwap > 0 && close > vwap) || regime === 'UPTREND' || sm === 'ACCUMULATION') stockPositive = true;
    if ((sma200 > 0 && close < sma200) || (vwap > 0 && close < vwap) || regime === 'DOWNTREND' || sm === 'DISTRIBUTION') stockNegative = true;

    if (heat && heat.sector) {
      out.reason = heat.reason || `القطاع (${heat.sector}) محايد.`;
      out.details.push(`القطاع: ${heat.sector}`);
    } else {
      out.status = 'sector_unknown';
      out.score = 45;
      out.label = 'غير محدد';
      out.reason = 'لم يتم تحديد قطاع السهم بعد، لذلك التأثير محدود.';
      return out;
    }

    // إذا وُجد مرجع قطاع مرفوع من المستخدم، نعتمد عليه أولاً
    const refs = this.loadSectorReferences();
    const ref = refs[heat.sector] || null;
    const stockPerf = this.computeStockPerformance(rows);
    if (ref && stockPerf && Number.isFinite(ref.avgDailyChangePct)) {
      const deltaDaily = stockPerf.dailyChangePct - Number(ref.avgDailyChangePct || 0);
      const deltaPeriod = stockPerf.periodChangePct - Number(ref.avgPeriodChangePct || ref.avgDailyChangePct || 0);
      const blended = (deltaDaily * 0.7) + (deltaPeriod * 0.3);
      out.score = Math.max(0, Math.min(100, Math.round(50 + blended * 4)));
      out.scoreAdj = Math.max(-6, Math.min(6, Math.round(blended / 2)));
      out.refMode = 'uploaded_reference';
      out.reference = ref;
      out.details.push(`أداء السهم اليوم: ${stockPerf.dailyChangePct.toFixed(2)}%`);
      out.details.push(`أداء مرجع القطاع: ${Number(ref.avgDailyChangePct || 0).toFixed(2)}%`);
      out.details.push(`فرق القوة مقابل القطاع: ${deltaDaily >= 0 ? '+' : ''}${deltaDaily.toFixed(2)}%`);

      if (blended >= 2) {
        out.state = 'STRONG'; out.label = 'Strong'; out.reason = `السهم يقود قطاعه (${heat.sector}) بوضوح.`;
      } else if (blended <= -2) {
        out.state = 'WEAK'; out.label = 'Weak'; out.reason = `السهم أضعف من قطاعه (${heat.sector}) حاليًا.`;
      } else {
        out.state = 'NEUTRAL'; out.label = 'Neutral'; out.reason = `أداء السهم قريب من أداء قطاعه (${heat.sector}).`;
      }
      return out;
    }

    out.score += Math.max(-12, Math.min(12, sectorScore * 2));

    if (sectorScore > 0 && stockPositive) {
      out.score += 18;
      out.scoreAdj += 4;
      out.state = 'STRONG';
      out.label = 'Strong';
      out.reason = `القطاع (${heat.sector}) يدعم الاتجاه الحالي للسهم.`;
      out.details.push('السهم يتحرك مع قطاع قوي نسبيًا');
    } else if (sectorScore < 0 && stockPositive) {
      out.score -= 18;
      out.scoreAdj -= 4;
      out.state = 'WEAK';
      out.label = 'Weak';
      out.reason = `السهم يتحرك عكس قطاعه (${heat.sector}) وهذا يضعف الثقة.`;
      out.details.push('ارتفاع السهم غير مدعوم من القطاع');
    } else if (sectorScore < 0 && stockNegative) {
      out.score -= 8;
      out.scoreAdj -= 2;
      out.state = 'NEGATIVE';
      out.label = 'Negative';
      out.reason = `القطاع (${heat.sector}) تحت ضغط ويزيد من ضعف السهم.`;
      out.details.push('القطاع والسهم كلاهما تحت ضغط');
    } else if (sectorScore > 0 && stockNegative) {
      out.score += 5;
      out.state = 'MIXED';
      out.label = 'Mixed';
      out.reason = `القطاع (${heat.sector}) أفضل من السهم حاليًا؛ قد يوجد ضعف خاص في السهم.`;
      out.details.push('القطاع أفضل من أداء السهم');
    } else {
      out.state = 'NEUTRAL';
      out.label = 'Neutral';
      out.reason = heat.reason || `القطاع (${heat.sector}) محايد.`;
      out.details.push('لا يوجد توافق قوي أو تعارض واضح مع القطاع');
    }

    out.score = Math.max(0, Math.min(100, Math.round(out.score)));
    return out;
  }
};

window.sectorSyncLiteEngine = sectorSyncLiteEngine; window.marketSentinel.sectorSyncLiteEngine = sectorSyncLiteEngine;
window.safeEngine.wrap('sectorSyncLiteEngine');
