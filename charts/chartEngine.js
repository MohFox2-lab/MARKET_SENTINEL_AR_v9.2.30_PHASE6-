const chartEngine = {
    instance: null,

    makeFlatSeries(len, value){
        if(!Number.isFinite(Number(value))) return null;
        return Array.from({length: len}, () => Number(value));
    },

    makeRangeSeries(len, low, high){
        if(!Number.isFinite(Number(low)) || !Number.isFinite(Number(high))) return null;
        return {
            low: Array.from({length: len}, () => Number(low)),
            high: Array.from({length: len}, () => Number(high))
        };
    },

    guidanceDatasets(labelsLen, analysisResult){
        const tg = analysisResult?.tradeGuidance || null;
        if(!tg) return [];
        const mode = String(tg.mode || 'UNAVAILABLE').toUpperCase();
        const out = [];

        const pushLine = (label, value, borderColor, dash=[6,6]) => {
            const data = this.makeFlatSeries(labelsLen, value);
            if(!data) return;
            out.push({
                label,
                data,
                borderColor,
                borderWidth: 1.5,
                borderDash: dash,
                pointRadius: 0,
                fill: false,
                tension: 0
            });
        };

        const pushZone = (labelLow, labelHigh, zone, colorLow, colorHigh) => {
            if(!zone) return;
            const range = this.makeRangeSeries(labelsLen, zone.low, zone.high);
            if(!range) return;
            out.push({
                label: labelLow,
                data: range.low,
                borderColor: colorLow,
                borderWidth: 1,
                borderDash: [3,3],
                pointRadius: 0,
                fill: false,
                tension: 0
            });
            out.push({
                label: labelHigh,
                data: range.high,
                borderColor: colorHigh,
                borderWidth: 1,
                borderDash: [3,3],
                pointRadius: 0,
                fill: false,
                tension: 0
            });
        };

        if(mode === 'BUY' || mode === 'ACCUMULATE'){
            pushZone('Entry Zone (Low)', 'Entry Zone (High)', tg.entryZone, '#10b981', '#10b981');
            pushLine('Target 1', tg.targets?.[0]?.value, '#f59e0b');
            pushLine('Target 2', tg.targets?.[1]?.value, '#f59e0b');
            pushLine('Target 3', tg.targets?.[2]?.value, '#f59e0b');
            pushLine('Stop Loss', tg.stopLoss, '#ef4444');
        } else if(mode === 'WATCH'){
            pushZone('Monitoring Zone (Low)', 'Monitoring Zone (High)', tg.monitoringZone, '#8b5cf6', '#8b5cf6');
            pushLine('Confirmation Level', tg.confirmationLevel, '#10b981');
            pushLine('Invalidation Level', tg.invalidationLevel, '#ef4444');
        } else if(mode === 'REDUCE'){
            pushZone('Reduce Zone (Low)', 'Reduce Zone (High)', tg.entryZone, '#f59e0b', '#f59e0b');
            pushLine('Protection', tg.protection, '#ef4444');
            pushLine('Exit If Below', tg.invalidationLevel, '#ef4444', [2,4]);
        } else if(mode === 'EXIT'){
            pushLine('Exit Point', tg.exitPoint, '#ef4444');
            pushLine('Protection', tg.protection, '#f59e0b');
        }

        return out;
    },

    render: function(ctxId, marketData, analysisResult) {
        const canvas = document.getElementById(ctxId);
        if(!canvas || !window.Chart || !marketData || !Array.isArray(marketData.rows)) return;
        const ctx = canvas.getContext('2d');
        if(this.instance) this.instance.destroy();

        const rows = marketData.rows.slice(-100);
        const labels = rows.map(r => r.date);
        const prices = rows.map(r => r.close);

        const sma20Raw = indicators.SMA(marketData.rows, 20).slice(-100);
        const ema20Raw = indicators.EMA(marketData.rows, 20).slice(-100);
        const bb = indicators.BOLLINGER(marketData.rows, 20, 2);
        const bbUpper = (bb.upper || []).slice(-100);
        const bbLower = (bb.lower || []).slice(-100);

        const datasets = [
            {
                label: 'السعر (close)',
                data: prices,
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.1
            },
            {
                label: 'SMA 20',
                data: sma20Raw,
                borderColor: '#f59e0b',
                borderWidth: 1.5,
                borderDash: [5, 5],
                pointRadius: 0
            },
            {
                label: 'EMA 20',
                data: ema20Raw,
                borderColor: '#10b981',
                borderWidth: 1.2,
                borderDash: [2, 4],
                pointRadius: 0
            },
            {
                label: 'BB Upper',
                data: bbUpper,
                borderColor: '#6b7280',
                borderWidth: 1,
                borderDash: [3, 3],
                pointRadius: 0
            },
            {
                label: 'BB Lower',
                data: bbLower,
                borderColor: '#6b7280',
                borderWidth: 1,
                borderDash: [3, 3],
                pointRadius: 0
            },
            ...this.guidanceDatasets(labels.length, analysisResult)
        ];

        this.instance = new Chart(ctx, {
            type: 'line',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { intersect: false, mode: 'index' },
                plugins: {
                    legend: { position: 'top', align: 'end', labels: { font: { family: 'Cairo' } } }
                },
                scales: { x: { ticks: { maxTicksLimit: 10 } } }
            }
        });
    }
};

window.chartEngine = chartEngine;
window.marketSentinel.chartEngine = chartEngine;