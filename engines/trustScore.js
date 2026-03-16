const trustScoreEngine = {
  clamp(n, a = 0, b = 100) {
    return Math.max(a, Math.min(b, n));
  },

  band(score) {
    if (score >= 75) return 'high';
    if (score >= 50) return 'medium';
    return 'low';
  },

  light(score) {
    if (score >= 75) return '🟢';
    if (score >= 50) return '🟡';
    return '🔴';
  },

  calculate(inputs = {}) {
    let score = 50;
    const breakdown = [];
    const warnings = [];

    const add = (source, points, reason) => {
      const value = Number(points || 0);
      score += value;
      breakdown.push({ source, points: value, reason });
    };

    const context = inputs.context || {};
    const smartMoney = inputs.smartMoney || {};
    const liquidity = inputs.liquidity || {};
    const candlestickSignals = inputs.candlestickSignals || {};
    const sectorSync = inputs.sectorSync || {};
    const iceberg = inputs.iceberg || {};
    const bottomStrength = inputs.bottomStrength || {};
    const liquidityTrap = inputs.liquidityTrap || {};
    const smartMoneyPro = inputs.smartMoneyPro || {};
    const compositeSignals = inputs.compositeSignals || {};
    const crossMarket = inputs.crossMarket || {};
    const alerts = Array.isArray(inputs.alerts) ? inputs.alerts : [];
    const indicators = inputs.indicators || {};
    const earningsLayer = inputs.earningsLayer || {};
    const sectorLayer = inputs.sectorLayer || {};
    const hypeLayer = inputs.hypeLayer || {};
    const sectorHeatmap = inputs.sectorHeatmap || {};

    // Trend
    const regime = String(context.regime || '').toUpperCase();
    if (regime === 'UPTREND') add('trend', 5, 'الاتجاه العام صاعد');
    else if (regime === 'DOWNTREND') add('trend', -10, 'الاتجاه العام هابط');
    else if (regime === 'VOLATILE') add('trend', -8, 'الاتجاه العام متذبذب');

    // Liquidity
    const grade = String(liquidity.grade || '').toUpperCase();
    if (grade === 'A') add('liquidity', 5, 'السيولة قوية');
    else if (grade === 'D') add('liquidity', -10, 'السيولة ضعيفة');

    // Smart Money
    const smState = String(smartMoney.state || '').toUpperCase();
    if (smState === 'ACCUMULATION') add('smartMoney', 7, 'الأموال الذكية في حالة تجميع');
    else if (smState === 'DISTRIBUTION') add('smartMoney', -11, 'الأموال الذكية في حالة تصريف');

    // Momentum / Indicators
    const latestClose = Number(indicators.close || 0);
    const latestVolRatio = Number(indicators.volRatio || 0);
    const latestRsi = Number(indicators.rsi || 0);
    const latestVwap = Number(indicators.vwap || 0);
    const latestSma200 = Number(context.lastSma200 || 0);

    if (latestRsi >= 75) add('momentum', -6, 'RSI مرتفع');
    else if (latestRsi >= 65) add('momentum', -3, 'RSI أعلى من الطبيعي');
    else if (latestRsi > 0 && latestRsi <= 30) add('momentum', -2, 'RSI منخفض جدًا');

    if (latestVolRatio >= 2.5) add('volumeRatio', -5, 'نسبة حجم مرتفعة جدًا');
    else if (latestVolRatio >= 1.5) add('volumeRatio', -2, 'نسبة حجم أعلى من المعتاد');
    else if (latestVolRatio >= 1.0 && latestVolRatio <= 1.4) add('volumeRatio', 1, 'نسبة حجم طبيعية داعمة');

    if (latestSma200 > 0 && latestClose > latestSma200) add('longTrend', 5, 'السعر فوق SMA200');
    else if (latestSma200 > 0 && latestClose < latestSma200) add('longTrend', -7, 'السعر تحت SMA200');

    if (latestVwap > 0 && latestClose > latestVwap) add('vwap', 2, 'السعر فوق VWAP');
    else if (latestVwap > 0 && latestClose < latestVwap) add('vwap', -3, 'السعر تحت VWAP');

    // Bottom strength
    if (bottomStrength && bottomStrength.status === 'ok') {
      const bScore = Number(bottomStrength.score || 0);
      if (bScore >= 75) add('bottomStrength', 6, 'قاع قوي');
      else if (bScore >= 60) add('bottomStrength', 3, 'تعافٍ مبدئي');
      else if (bScore < 40) add('bottomStrength', -8, 'قاع كاذب محتمل');
    }

    // Smart Money Pro
    if (smartMoneyPro && smartMoneyPro.status === 'ok') {
      add('smartMoneyPro', Math.round(Number(smartMoneyPro.score || 0) / 5), 'إشارة Smart Money Pro');
    } else {
      warnings.push('Smart Money Pro غير متاح');
    }

    // Alerts penalty
    const totalPenalty = alerts.reduce((sum, a) => sum + Number(a?.penalty || 0), 0);
    if (totalPenalty > 0) add('alerts', -Math.min(totalPenalty, 45), 'تنبيهات المخاطر');
    else breakdown.push({ source: 'alerts', points: 0, reason: 'لا توجد خصومات كبيرة من التنبيهات' });

    // Optional layers — must not block score
    add('earningsLayer', Number(earningsLayer.scoreAdj || 0), earningsLayer.reason || 'تعديل طبقة الأرباح');
    add('sectorCompare', Number(sectorLayer.scoreAdj || 0), sectorLayer.reason || 'تعديل طبقة مقارنة القطاع');
    add('hypeDetector', Number(hypeLayer.scoreAdj || 0), hypeLayer.reason || 'تعديل طبقة الضجيج');
    add('sectorHeatmap', Number(sectorHeatmap.scoreAdj || 0), sectorHeatmap.reason || 'تعديل خريطة القطاعات');
    add('sectorSync', Number(sectorSync.scoreAdj || 0), sectorSync.reason || 'تعديل مزامنة القطاع');
    add('crossMarket', Number(crossMarket.scoreAdj || 0), (crossMarket.reasons && crossMarket.reasons[0]) || 'تعديل السياق العالمي');

    if (!sectorSync || sectorSync.status === 'not_loaded' || sectorSync.label === 'غير متاح') {
      warnings.push('القطاع غير متاح، لكن التحليل مستمر');
    }

    if (!iceberg || iceberg.status === 'not_loaded' || iceberg.found === false) {
      warnings.push('Iceberg غير متاح أو غير مؤكد');
    }

    // Candlestick
    let candlestickAdj = 0;
    try {
      if (candlestickSignals && candlestickSignals.top) {
        const conf = Number(candlestickSignals.confidence || 0);
        const t = String(candlestickSignals.top.type || '');
        if (conf >= 70) candlestickAdj = t.startsWith('BULL') ? 2 : (t.startsWith('BEAR') ? -2 : 0);
        else if (conf >= 40) candlestickAdj = t.startsWith('BULL') ? 1 : (t.startsWith('BEAR') ? -1 : 0);
      }
    } catch (e) {}
    add('candlestick', candlestickAdj, 'إشارة الشموع');

    // Composite
    add('compositeSignals', Number(compositeSignals.scoreAdj || 0), 'إشارة مركبة');

    // Liquidity Trap
    if (liquidityTrap && liquidityTrap.status === 'ok') {
      if (liquidityTrap.level === 'HIGH') add('liquidityTrap', -10, 'فخ سيولة مرتفع');
      else if (liquidityTrap.level === 'MED') add('liquidityTrap', -4, 'فخ سيولة متوسط');
      else add('liquidityTrap', 0, 'لا توجد إشارة قوية لفخ السيولة');
    }

    // Iceberg lite is optional but can contribute if present
    if (iceberg && iceberg.found) {
      add('iceberg', 2, 'نشاط أوامر مخفية محتمل');
    }

    score = this.clamp(Math.round(score), 0, 100);

    return {
      score,
      probability: score,
      confidenceBand: this.band(score),
      breakdown,
      warnings,
      light: this.light(score)
    };
  }
};

window.trustScoreEngine = trustScoreEngine;
window.marketSentinel.trustScoreEngine = trustScoreEngine;