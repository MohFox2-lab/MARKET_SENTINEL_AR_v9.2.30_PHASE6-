function _tgNum(x){ const n = Number(x); return Number.isFinite(n) ? n : null; }
function _tgRound(x){ const n = Number(x); return Number.isFinite(n) ? Number(n.toFixed(2)) : null; }

const tradeGuidanceEngine = {
  build(result){
    const decisionObj = result?.decision || {};
    const decision = String(decisionObj.decision || decisionObj.normalizedTag || 'UNAVAILABLE').toUpperCase();
    const currentPrice = _tgNum(result?.indicators?.close);
    const confidenceValue = _tgNum(decisionObj.confidenceValue ?? result?.trust?.score) ?? 0;
    const regime = String(result?.context?.regime || '').toUpperCase();
    const atrRatio = _tgNum(result?.context?.atrRatio) ?? 0;
    const structure = result?.marketStructure || {};
    const peaks = Array.isArray(structure.peaks) ? structure.peaks : [];
    const troughs = Array.isArray(structure.troughs) ? structure.troughs : [];
    const nearestPeak = structure?.nearestPeak || null;
    const nearestTrough = structure?.nearestTrough || null;
    const latestHigherTrough = structure?.latestHigherTrough || null;
    const failedResistance = structure?.failedResistance || null;

    const out = {
      mode: decision,
      title: '',
      entryZone: null,
      monitoringZone: null,
      confirmationLevel: null,
      invalidationLevel: null,
      targets: [],
      stopLoss: null,
      protection: null,
      exitPoint: null,
      riskLevel: confidenceValue >= 75 ? 'منخفض' : (confidenceValue >= 55 ? 'متوسط' : 'مرتفع'),
      movementWindow: null,
      note: ''
    };

    const trendDirection =
      regime === 'UPTREND' ? 'صاعد' :
      regime === 'DOWNTREND' ? 'هابط' :
      regime === 'VOLATILE' ? 'متذبذب' :
      'عرضي';

    const volatilityLabel =
      atrRatio >= 0.05 ? 'عالي' :
      atrRatio >= 0.025 ? 'متوسط' :
      'منخفض';

    const peakPrices = peaks.map(p => _tgNum(p?.price)).filter(v => Number.isFinite(v) && (!Number.isFinite(currentPrice) || v > currentPrice)).sort((a,b)=>a-b);
    const troughPricesBelow = troughs.map(t => _tgNum(t?.price)).filter(v => Number.isFinite(v) && (!Number.isFinite(currentPrice) || v < currentPrice)).sort((a,b)=>b-a);

    const nearestPeakPrice = _tgNum(nearestPeak?.price);
    const nearestTroughPrice = _tgNum(nearestTrough?.price);
    const higherTroughPrice = _tgNum(latestHigherTrough?.price);
    const failedResistancePrice = _tgNum(failedResistance?.price);

    const widen = volatilityLabel === 'عالي' ? 0.012 : volatilityLabel === 'متوسط' ? 0.008 : 0.005;

    if(!Number.isFinite(currentPrice) || decision === 'UNAVAILABLE'){
      out.mode = 'UNAVAILABLE';
      out.title = 'غير متاح';
      out.note = 'البيانات الأساسية غير كافية لبناء خطة تداول صالحة.';
      out.movementWindow = 'غير متاح';
      return out;
    }

    if(decision === 'BUY' || decision === 'ACCUMULATE'){
      out.title = decision === 'BUY' ? 'خطة شراء' : 'خطة زيادة كمية / بناء مركز';
      const supportBase =
        Number.isFinite(higherTroughPrice) ? higherTroughPrice :
        Number.isFinite(nearestTroughPrice) ? nearestTroughPrice :
        currentPrice * (1 - widen);

      const low = Math.min(currentPrice, supportBase);
      const high = Math.max(currentPrice, supportBase);
      out.entryZone = { low: _tgRound(low), high: _tgRound(high) };

      const t1 = Number.isFinite(peakPrices[0]) ? peakPrices[0] : _tgRound(currentPrice * 1.03);
      const t2 = Number.isFinite(peakPrices[1]) ? peakPrices[1] : _tgRound(Math.max(t1 * 1.02, currentPrice * 1.06));
      const t3 = Number.isFinite(peakPrices[2]) ? peakPrices[2] : _tgRound(Math.max(t2 * 1.02, currentPrice * 1.09));
      out.targets = [
        { label: 'الهدف 1', value: _tgRound(t1) },
        { label: 'الهدف 2', value: _tgRound(t2) },
        { label: 'الهدف 3', value: _tgRound(t3) }
      ];

      const stop = Number.isFinite(nearestTroughPrice) ? nearestTroughPrice : _tgRound(low * (1 - widen));
      out.stopLoss = _tgRound(Math.min(stop, out.entryZone.low));
      out.movementWindow = '3–7 أيام';
      out.note = decision === 'BUY'
        ? `الخطة مبنية على أقرب قمة فوق السعر الحالي وآخر قاع صالح أسفل الدخول. الاتجاه ${trendDirection} والتذبذب ${volatilityLabel}.`
        : `الخطة مناسبة لبناء مركز تدريجي أو زيادة كمية بحذر، اعتمادًا على القاع الأقرب والأهداف التاريخية فوق السعر. الاتجاه ${trendDirection} والتذبذب ${volatilityLabel}.`;
      return out;
    }

    if(decision === 'WATCH'){
      out.title = 'خطة متابعة';
      const monitorLow = Number.isFinite(nearestTroughPrice) ? nearestTroughPrice : _tgRound(currentPrice * (1 - widen));
      const monitorHigh = Number.isFinite(nearestPeakPrice) ? nearestPeakPrice : _tgRound(currentPrice * (1 + widen));
      out.monitoringZone = { low: _tgRound(Math.min(monitorLow, currentPrice)), high: _tgRound(Math.max(monitorHigh, currentPrice)) };
      out.confirmationLevel = _tgRound(Number.isFinite(nearestPeakPrice) ? nearestPeakPrice : currentPrice * (1 + widen));
      out.invalidationLevel = _tgRound(Number.isFinite(nearestTroughPrice) ? nearestTroughPrice : currentPrice * (1 - widen));
      out.movementWindow = 'مراقبة فقط / انتظار';
      out.note = `لا توجد أفضلية دخول حاسمة الآن. راقب اختراق مستوى التأكيد أو كسر مستوى إلغاء الفكرة. الاتجاه ${trendDirection} والتذبذب ${volatilityLabel}.`;
      return out;
    }

    if(decision === 'REDUCE'){
      out.title = 'خطة تخفيف';
      const resistance = Number.isFinite(nearestPeakPrice) ? nearestPeakPrice :
                         Number.isFinite(failedResistancePrice) ? failedResistancePrice :
                         _tgRound(currentPrice * (1 + widen));
      const protect = Number.isFinite(higherTroughPrice) ? higherTroughPrice :
                      Number.isFinite(nearestTroughPrice) ? nearestTroughPrice :
                      _tgRound(currentPrice * (1 - widen));
      out.entryZone = { low: _tgRound(Math.min(currentPrice, resistance)), high: _tgRound(Math.max(currentPrice, resistance)) };
      out.protection = _tgRound(protect);
      out.invalidationLevel = _tgRound(protect);
      out.movementWindow = '1–5 أيام';
      out.note = `يُنصح بالتخفيف قرب المقاومة الأقرب مع حماية أسفل آخر قاع صاعد صالح. إذا كُسر مستوى الحماية تتحول الحالة إلى خروج. الاتجاه ${trendDirection} والتذبذب ${volatilityLabel}.`;
      return out;
    }

    if(decision === 'EXIT'){
      out.title = 'خطة خروج / حماية رأس المال';
      out.exitPoint = _tgRound(currentPrice);
      out.protection = _tgRound(Number.isFinite(higherTroughPrice) ? higherTroughPrice :
                                Number.isFinite(nearestTroughPrice) ? nearestTroughPrice :
                                currentPrice * (1 - widen));
      out.movementWindow = '1–5 أيام';
      out.note = `الخطة مخصصة لحماية رأس المال والخروج المنضبط، وليست منطقة دخول. الاتجاه ${trendDirection} والتذبذب ${volatilityLabel}.`;
      return out;
    }

    out.mode = 'UNAVAILABLE';
    out.title = 'غير متاح';
    out.note = 'تعذر مطابقة القرار مع عقد Trade Guidance الحالي.';
    out.movementWindow = 'غير متاح';
    return out;
  }
};

window.tradeGuidanceEngine = tradeGuidanceEngine;
window.marketSentinel.tradeGuidanceEngine = tradeGuidanceEngine;