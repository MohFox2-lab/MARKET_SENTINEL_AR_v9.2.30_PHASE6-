const decisionEngine = {
  /**
   * Decision normalization layer
   * Rule basis:
   * - Trust Score + Trend only
   * - Missing sector does not block decision
   * - Missing optional engines do not block decision
   * - UNAVAILABLE only when core data is invalid
   */
  getDecision: function (result) {
    const score = Number(result?.trust?.score ?? 0);
    const rows = Array.isArray(result?._rows) ? result._rows : [];
    const close = Number(result?.indicators?.close ?? 0);
    const regime = String(result?.context?.regime || '').toUpperCase();

    const hasCoreData =
      rows.length >= 2 &&
      Number.isFinite(score) &&
      Number.isFinite(close) &&
      close > 0;

    const trend =
      regime === 'UPTREND' ? 'UPTREND' :
      regime === 'DOWNTREND' ? 'DOWNTREND' :
      regime === 'VOLATILE' ? 'VOLATILE' :
      'RANGE';

    let normalized = 'UNAVAILABLE';
    if (!hasCoreData) {
      normalized = 'UNAVAILABLE';
    } else if (score >= 80 && trend === 'UPTREND') {
      normalized = 'BUY';
    } else if (score >= 70 && trend !== 'DOWNTREND') {
      normalized = 'ACCUMULATE';
    } else if (score >= 55) {
      normalized = 'WATCH';
    } else if (score >= 40) {
      normalized = 'REDUCE';
    } else {
      normalized = 'EXIT';
    }

    const legacyMap = {
      BUY: 'OPPORTUNITY_HIGH',
      ACCUMULATE: 'OPPORTUNITY_CAUTION',
      WATCH: 'MONITOR',
      REDUCE: 'HIGH_RISK',
      EXIT: 'AVOID',
      UNAVAILABLE: 'AVOID'
    };

    const labelMap = {
      BUY: 'شراء',
      ACCUMULATE: 'زيادة الكمية',
      WATCH: 'احتفاظ / تحت المتابعة',
      REDUCE: 'تصريف جزء منها',
      EXIT: 'بيع',
      UNAVAILABLE: 'غير متاح'
    };

    const colorMap = {
      BUY: 'text-success border-success',
      ACCUMULATE: 'text-success border-success',
      WATCH: 'text-warning border-warning',
      REDUCE: 'text-danger border-danger',
      EXIT: 'text-danger border-danger',
      UNAVAILABLE: 'text-secondary border-secondary'
    };

    const confidenceValue = hasCoreData ? Math.max(0, Math.min(100, Math.round(score))) : 0;
    const confidence =
      confidenceValue >= 75 ? 'high' :
      confidenceValue >= 55 ? 'متوسط' :
      'low';

    const trendReasonMap = {
      UPTREND: 'الاتجاه العام صاعد',
      DOWNTREND: 'الاتجاه العام هابط',
      RANGE: 'الاتجاه العام عرضي/نطاق',
      VOLATILE: 'الاتجاه العام متذبذب'
    };

    const scoreReason =
      !hasCoreData ? 'البيانات الأساسية غير كافية لإصدار قرار صالح' :
      confidenceValue >= 80 ? 'درجة الثقة قوية' :
      confidenceValue >= 70 ? 'درجة الثقة جيدة' :
      confidenceValue >= 55 ? 'درجة الثقة متوسطة' :
      confidenceValue >= 40 ? 'درجة الثقة ضعيفة نسبيًا' :
      'درجة الثقة منخفضة';

    const reasons = [scoreReason, trendReasonMap[trend] || 'الاتجاه العام غير واضح'];
    const reason = reasons.join(' — ');

    return {
      decision: normalized,
      confidenceValue,
      confidence,
      reason,
      tag: legacyMap[normalized],
      normalizedTag: normalized,
      label: labelMap[normalized],
      colorClass: colorMap[normalized],
      reasons,
      note: 'تم تطبيع القرار إلى الحالات الست المعتمدة دون الاعتماد على القطاع أو اكتمال جميع المحركات.'
    };
  }
};

window.decisionEngine = decisionEngine;