
function normalizeMsSymbol(sym){
    const s = String(sym || '').trim().toUpperCase();
    if(!s) return '';
    if(/^\d{4}$/.test(s)) return s + '.SR';
    return s;
}

function getCurrentSectorSymbol(){
    const current = (window.marketSentinel && window.marketSentinel.marketData && window.marketSentinel.marketData.symbol) || document.getElementById('symbol-input')?.value || '';
    return normalizeMsSymbol(current);
}

function loadSectorReferenceMap(){
    try { return JSON.parse(localStorage.getItem('MS_SECTOR_REFERENCES') || '{}') || {}; } catch(e){ return {}; }
}

function saveSectorReferenceMap(map){
    try { localStorage.setItem('MS_SECTOR_REFERENCES', JSON.stringify(map || {})); } catch(e){}
}

function setSectorStatus(msg, kind){
    const el = document.getElementById('sector-file-status');
    if(!el) return;
    el.textContent = msg;
    el.className = 'mt-2 text-sm ' + (kind === 'error' ? 'text-red-600' : (kind === 'success' ? 'text-green-700' : 'text-gray-600'));
}

async function attachSectorReferenceFiles(files){
    const list = Array.from(files || []);
    if(!list.length) return;
    const symbol = getCurrentSectorSymbol();
    if(!symbol){ ui.showToast('حمّل ملف السهم أو اكتب الرمز أولاً', 'error'); return; }
    const meta = window.sectorHeatmapEngine ? sectorHeatmapEngine.getMetaForSymbol(symbol) : null;
    const sector = meta?.sector || (window.sectorHeatmapEngine ? sectorHeatmapEngine.getSectorForSymbol(symbol) : null);
    if(!sector){ ui.showToast('التطبيق لم يتعرف على قطاع السهم بعد', 'error'); return; }

    const refs = [];
    for(const file of list){
        const parsed = await dataEngine.loadSectorReferenceFile(file);
        refs.push(parsed);
    }
    const valid = refs.filter(r => Number.isFinite(r.dailyChangePct));
    if(!valid.length){ throw new Error('لم يتم استخراج أي مرجع قطاع صالح'); }

    const avgDaily = valid.reduce((s,r)=>s + Number(r.dailyChangePct||0),0) / valid.length;
    const periodVals = valid.filter(r => Number.isFinite(r.periodChangePct));
    const avgPeriod = periodVals.length ? (periodVals.reduce((s,r)=>s + Number(r.periodChangePct||0),0) / periodVals.length) : avgDaily;

    const map = loadSectorReferenceMap();
    map[sector] = {
        sector,
        symbol,
        refs: valid.map(r => ({
            name: r.name,
            mode: r.mode,
            dailyChangePct: Number((r.dailyChangePct||0).toFixed(3)),
            periodChangePct: Number((r.periodChangePct||0).toFixed(3)),
            rowsCount: r.rowsCount || 0
        })),
        avgDailyChangePct: Number(avgDaily.toFixed(3)),
        avgPeriodChangePct: Number(avgPeriod.toFixed(3)),
        updatedAt: Date.now()
    };
    saveSectorReferenceMap(map);
    setSectorStatus(`تم تحميل مرجع القطاع (${sector}) — ${valid.length} ملف/ملفات`, 'success');
    ui.showToast('تم ربط مرجع القطاع بالسهم الحالي', 'success');
}

window.marketSentinel = window.marketSentinel || {};
window.marketSentinel.marketData = null;
window.lastAnalysis = window.lastAnalysis || null;
window.analysisResults = window.analysisResults || [];

function persistSharedAnalyses() {
    try {
        localStorage.setItem("MS_LAST_ANALYSES", JSON.stringify(window.analysisResults || []));
    } catch(e) {}
}

function syncSharedAnalysisState(analysis) {
    if(!analysis || !analysis.symbol) return;
    window.lastAnalysis = analysis;
    window.analysisResults = Array.isArray(window.analysisResults) ? window.analysisResults : [];
    const symbol = String(analysis.symbol);
    const filtered = window.analysisResults.filter(item => String((item && item.symbol) || '') !== symbol);
    filtered.push(analysis);
    window.analysisResults = filtered;
    persistSharedAnalyses();
}

// Render specific tab from shared state
function renderTabContent(tabId, analysis) {
    if(!analysis) return;

    switch(tabId) {
        case 'view-details':
            renderStockDetails(analysis);
            break;
        case 'view-dashboard':
        case 'view-data':
            break;
        case 'view-fundamentals':
            try { if(window.advancedUI && advancedUI.renderFundamentals) advancedUI.renderFundamentals(analysis); } catch(e){}
            break;
        case 'view-alerts':
            try { if(window.advancedUI && advancedUI.renderAlerts) advancedUI.renderAlerts(analysis); } catch(e){}
            break;
        case 'view-smart-money-pro':
        case 'view-smartmoneypro':
            try { if(window.advancedUI) advancedUI.renderSmartMoneyPro(analysis); } catch(e){}
            break;
        case 'view-sentiment':
            try { if(window.advancedUI && advancedUI.renderSentiment) advancedUI.renderSentiment(analysis); } catch(e){}
            break;
        case 'view-earnings':
            try { if(window.advancedUI && advancedUI.renderEarnings) advancedUI.renderEarnings(analysis); } catch(e){}
            break;
        case 'view-hype':
            try { if(window.advancedUI && advancedUI.renderHype) advancedUI.renderHype(analysis); } catch(e){}
            break;
        case 'view-controls':
        case 'view-riskcontrols':
            try { if(window.advancedUI) advancedUI.renderRiskControls(analysis); } catch(e){}
            break;
        case 'view-liquidity-trap':
        case 'view-liquiditytrap':
            try { if(window.advancedUI) advancedUI.renderLiquidityTrap(analysis); } catch(e){}
            break;
        case 'view-portfolioRadar':
            try { if(window.advancedUI) advancedUI.renderPortfolioRadar(window.analysisResults); } catch(e){}
            break;
    }
}

// Update all modules after successful analysis
function refreshAllModules(analysis) {
    if(!analysis) return;
    syncSharedAnalysisState(analysis);
    console.log("📊 Refreshing all modules with:", analysis.symbol);

    try {
        if(window.advancedUI) {
            advancedUI.renderSmartMoneyPro(analysis);
            advancedUI.renderRiskControls(analysis);
            advancedUI.renderLiquidityTrap(analysis);
            if(advancedUI.renderPortfolioRadar) advancedUI.renderPortfolioRadar(window.analysisResults);
        }
    } catch(e) {
        console.error("❌ Error refreshing modules:", e);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('version-badge').textContent = `v${MS_VERSION.version} • ${MS_VERSION.build_tag}`;
    const clearAllButton = document.getElementById('dashboard-clear-all');
    if(clearAllButton){
        clearAllButton.addEventListener('click', () => {
            if(confirm('هل تريد مسح جميع الأسهم المحللة من لوحة المتابعة؟')){
                clearArchiveAll();
            }
        });
    }
    
    // Tab switching — render from shared state
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = e.currentTarget.dataset.target;
            if(!target) return;
            ui.switchTab(target);

            if(window.lastAnalysis){
                renderTabContent(target, window.lastAnalysis);
            }
        });
    });

    // File رفع
    document.getElementById('file-upload').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if(!file) return;
        try {
            const rows = await dataEngine.loadFromFile(file);
            let symbol = document.getElementById('symbol-input').value.trim() || file.name.split('.')[0];
            setMarketData({ symbol, source: "CSV رفع", rows });
            ui.showToast("تم تحميل البيانات بنجاح", "success");
        } catch(err) {
            ui.showToast(err.message, "error");
        }
    });

    // رفع ملف/ملفات مرجع القطاع (اختياري)
    document.getElementById('sector-file-upload')?.addEventListener('change', async (e) => {
        const files = e.target.files;
        if(!files || !files.length) return;
        try {
            await attachSectorReferenceFiles(files);
        } catch(err) {
            setSectorStatus(err.message || 'فشل تحميل مرجع القطاع', 'error');
            ui.showToast(err.message || 'فشل تحميل مرجع القطاع', 'error');
        }
    });

    // لصق CSV
    document.getElementById('btn-parse-paste').addEventListener('click', () => {
        const text = document.getElementById('csv-paste').value;
        if(!text.trim()) {
            ui.showToast("يرجى لصق البيانات أولاً", "error");
            return;
        }
        try {
            const rows = dataEngine.parseCSV(text);
            let symbol = document.getElementById('symbol-input').value.trim() || "PASTED_DATA";
            setMarketData({ symbol, source: "Text لصق", rows });
            ui.showToast("تم تحميل البيانات بنجاح", "success");
        } catch(err) {
            ui.showToast(err.message, "error");
        }
    });

    // Sample البيانات
    document.getElementById('btn-load-sample').addEventListener('click', async () => {
        const file = document.getElementById('sample-select').value;
        try {
            const res = await fetch(file);
            if(!res.ok) throw new Error("لم يتم العثور على العينة");
            const text = await res.text();
            const rows = dataEngine.parseCSV(text);
            const symbol = file.includes('2222') ? '2222.SR' : 'AAPL';
            document.getElementById('symbol-input').value = symbol;
            setMarketData({ symbol, source: "Sample", rows });
            ui.showToast("تم تحميل العينة بنجاح", "success");
        } catch(err) {
            ui.showToast(err.message, "error");
        }
    });

    // Run Analysis
    document.getElementById('btn-run-analysis').addEventListener('click', async () => {
        if(!window.marketSentinel.marketData) return;
        
        // Update symbol if changed
        const newSym = document.getElementById('symbol-input').value.trim();
        if(newSym) window.marketSentinel.marketData.symbol = newSym;
        
        ui.showLoading(true);
        setTimeout(async () => {
            try {
                // تحميل مؤشرات مرجعية للسياق العالمي (اختياري)
                try {
                    const sym = window.marketSentinel.marketData.symbol;
                    const want = (window.crossMarketEngine ? crossMarketEngine.guessBenchmarks(sym) : []);
                    const bmMap = {};
                    for(const bm of want){
                        try {
                            const chart = await window.fetchEngine.fetchYahooChart({ symbol: bm, range: '6mo', interval: '1d' });
                            bmMap[bm] = window.fetchEngine.yahooToRows(chart);
                        } catch(e) {}
                    }
                    if(Object.keys(bmMap).length){
                        window.marketSentinel.marketData.benchmarks = bmMap;
                    }
                } catch(e) {}

                window.lastAnalysis = analysisEngine.run(window.marketSentinel.marketData);
                syncSharedAnalysisState(window.lastAnalysis);
                renderStockDetails(window.lastAnalysis);
                refreshAllModules(window.lastAnalysis);
                document.getElementById('tab-details').classList.remove('hidden');
                ui.switchTab('view-details');
                ui.showToast("تم التحليل بنجاح", "success");

                const archiveRaw = storage.loadData(storage.keys.ARCHIVE) || [];
                const archive = normalizeArchive(archiveRaw);
                const newItem = { id: `${window.marketSentinel.marketData.symbol}_${Date.now()}`, symbol: window.marketSentinel.marketData.symbol, date: new Date().toISOString(), score: window.lastAnalysis.trust.score };
                archive.push(newItem);
                storage.saveData(storage.keys.ARCHIVE, archive);
                renderDashboard();
                
            } catch(err) {
                ui.showToast(err.message, "error");
                console.error(err);
            }
            ui.showLoading(false);
        }, 800); // Fake delay for UX
    });
    
    // إعادة ضبط
    document.getElementById('btn-reset').addEventListener('click', () => {
        window.marketSentinel.marketData = null;
        window.lastAnalysis = null;
        document.getElementById('data-summary').textContent = "لم يتم تحميل أي بيانات";
        document.getElementById('btn-run-analysis').disabled = true;
        document.getElementById('tab-details').classList.add('hidden');
        document.getElementById('file-upload').value = '';
        document.getElementById('csv-paste').value = '';
        ui.switchTab('view-dashboard');
        ui.showToast("تم إعادة الضبط", "info");
    });
    
    // حفظ/تصدير + History
    bindSaveExportButtons();
    renderHistory();

    // اختبار ضغط المحفظة Test
    if (window.portfolioUI && typeof window.portfolioUI.init === 'function') {
        window.portfolioUI.init();
    }

    // تفاصيل السهم Subtabs (داخل التحليل والتفاصيل)
    initStockDetailsSubtabs();

// بروكسي جلب (ياهو via Cloudflare عامل (Worker))
    try {
        const proxyInput = document.getElementById('proxy-url');
        const saveProxyButton = document.getElementById('btn-save-proxy');
        const fetchDataButton = document.getElementById('btn-fetch-data');
        const fetchStatus = document.getElementById('fetch-status');

        if (proxyInput) {
            const saved = (localStorage.getItem('MS_PROXY_URL') || '').trim();
            if (saved) proxyInput.value = saved;
        }

        saveProxyButton && saveProxyButton.addEventListener('click', () => {
            const v = (proxyInput?.value || '').trim().replace(/\/+$/,'');
            if (!v) { ui.showToast("ضع رابط الـ بروكسي أولاً", "error"); return; }
            localStorage.setItem('MS_PROXY_URL', v);
            ui.showToast("تم حفظ رابط الـ بروكسي", "success");
        });

        fetchDataButton && fetchDataButton.addEventListener('click', async () => {
            const symbol = (document.getElementById('fetch-symbol')?.value || '').trim();
            const range = (document.getElementById('fetch-range')?.value || '6mo').trim();
            const interval = (document.getElementById('fetch-interval')?.value || '1d').trim();

            if (fetchStatus) fetchStatus.textContent = "جارِ جلب البيانات...";
            try {
                const chart = await window.fetchEngine.fetchYahooChart({ symbol, range, interval });
                const rows = window.fetchEngine.yahooToRows(chart);

                setMarketData({ symbol, source: `ياهو via بروكسي (${range}/${interval})`, rows });
                ui.showToast("تم جلب البيانات وتحميلها", "success");
                if (fetchStatus) fetchStatus.textContent = `تم ✅ (${rows.length} صف)`;
            } catch (err) {
                console.error(err);
                ui.showToast(err.message || "فشل جلب البيانات", "error");
                if (fetchStatus) fetchStatus.textContent = "فشل الجلب. تحقق من بروكسي URL والرمز.";
            }
        });
    } catch (e) {
        // ignore
    }



    // ✅ لوحة المتابعة Quick حلّل (Universal symbol Box)
    try {
        const goDataButton = document.getElementById('dashboard-btn-go-data');
        const analyzeButton = document.getElementById('dashboard-btn-analyze');
        const symInput = document.getElementById('dashboard-symbol-input');
        const rangeSel = document.getElementById('dashboard-range');

        goDataButton && goDataButton.addEventListener('click', () => ui.switchTab('view-data'));

        const runFromDashboard = async () => {
            const raw = (symInput?.value || '').trim();
            const symbol = normalizeSymbol(raw);
            if (!symbol) { ui.showToast("اكتب symbol أولاً", "error"); return; }

            const proxy = (window.fetchEngine && window.fetchEngine.getProxyUrl) ? window.fetchEngine.getProxyUrl() : '';
            if (!proxy) {
                ui.showToast("لم يتم ضبط بروكسي للجلب. انتقل إلى (البيانات والإعدادات) واضبط بروكسي أو ارفع CSV.", "error");
                ui.switchTab('view-data');
                refreshAllModules(window.lastAnalysis);
                const si = document.getElementById('symbol-input');
                if (si) si.value = symbol;
                return;
            }

            ui.showLoading(true);
            try {
                const range = (rangeSel?.value || '6mo').trim();
                const chart = await window.fetchEngine.fetchYahooChart({ symbol, range, interval: '1d' });
                const rows = window.fetchEngine.yahooToRows(chart);
                setMarketData({ symbol, source: `ياهو via بروكسي (${range}/1d)`, rows });

                // Run analysis immediately
                // تحميل مؤشرات مرجعية للسياق العالمي (اختياري)
                try {
                    const sym = window.marketSentinel.marketData.symbol;
                    const want = (window.crossMarketEngine ? crossMarketEngine.guessBenchmarks(sym) : []);
                    const bmMap = {};
                    for(const bm of want){
                        try {
                            const chart = await window.fetchEngine.fetchYahooChart({ symbol: bm, range: '6mo', interval: '1d' });
                            bmMap[bm] = window.fetchEngine.yahooToRows(chart);
                        } catch(e) {}
                    }
                    if(Object.keys(bmMap).length){
                        window.marketSentinel.marketData.benchmarks = bmMap;
                    }
                } catch(e) {}

                window.lastAnalysis = analysisEngine.run(window.marketSentinel.marketData);
                syncSharedAnalysisState(window.lastAnalysis);
                renderStockDetails(window.lastAnalysis);
                refreshAllModules(window.lastAnalysis);
                document.getElementById('tab-details').classList.remove('hidden');

                // حفظ to archive + refresh dashboard
                const archiveRaw = storage.loadData(storage.keys.ARCHIVE) || [];
                const archive = normalizeArchive(archiveRaw);
                archive.push({ id: `${window.marketSentinel.marketData.symbol}_${Date.now()}`, symbol: window.marketSentinel.marketData.symbol, date: new Date().toISOString(), score: window.lastAnalysis.trust.score });
                storage.saveData(storage.keys.ARCHIVE, archive);
                renderDashboard();

                ui.switchTab('view-details');
                ui.showToast("تم التحليل بنجاح", "success");
            } catch (err) {
                console.error(err);
                ui.showToast(err.message || "فشل التحليل", "error");
            } finally {
                ui.showLoading(false);
            }
        };

        analyzeButton && analyzeButton.addEventListener('click', runFromDashboard);
        symInput && symInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') runFromDashboard(); });
    } catch(e) { /* ignore */ }


    renderDashboard();
});


// ===============================
// يدوي Layers UI (Static)
// اتجاه الأرباح + Sector Compare + كاشف الضجيج
// ===============================
document.addEventListener('DOMContentLoaded', () => {
    try {
        const elEarn = document.getElementById('ml-earnings');
        const elSec  = document.getElementById('ml-sector');
        const elDelta= document.getElementById('ml-sector-delta');
        const elHype = document.getElementById('ml-hype');
        const elNews = document.getElementById('ml-news');

        const loadButton = document.getElementById('btn-ml-load');
        const saveButton = document.getElementById('btn-ml-save');
        const clearButton= document.getElementById('btn-ml-clear');

        const currentsymbol = () => {
            const s1 = (document.getElementById('symbol-input')?.value || '').trim();
            const s2 = (window.marketSentinel.marketData?.symbol || '').trim();
            return (s1 || s2 || '').toUpperCase();
        };

        const fillForm = (manual) => {
            const m = manual || {};
            if (elEarn) elEarn.value = String(m?.earnings?.mode || 'unknown');
            if (elSec) elSec.value = String(m?.sector?.name || '');
            if (elDelta) elDelta.value = (m?.sector?.valuation_delta_pct ?? '');
            if (elHype) elHype.value = (m?.sentiment?.hype_score ?? '');
            if (elNews) elNews.value = (m?.sentiment?.news_severity ?? '');
        };

        loadButton && loadButton.addEventListener('click', () => {
            const sym = currentsymbol();
            if (!sym) { ui.showToast('اكتب symbol أولاً', 'error'); return; }
            const manual = storage.loadManual(sym);
            fillForm(manual);
            ui.showToast('تم تحميل القيم (إن وجدت)', 'info');
        });

        saveButton && saveButton.addEventListener('click', () => {
            const sym = currentsymbol();
            if (!sym) { ui.showToast('اكتب symbol أولاً', 'error'); return; }
            const payload = {
                earnings: { mode: String(elEarn?.value || 'unknown') },
                sector: {
                    name: String(elSec?.value || ''),
                    valuation_delta_pct: (elDelta?.value === '' ? null : Number(elDelta?.value))
                },
                sentiment: {
                    hype_score: (elHype?.value === '' ? null : Number(elHype?.value)),
                    news_severity: (elNews?.value === '' ? null : Number(elNews?.value))
                }
            };
            storage.saveManual(sym, payload);
            ui.showToast('تم حفظ الطبقات المتقدمة لهذا السهم', 'success');
        });

        clearButton && clearButton.addEventListener('click', () => {
            const sym = currentsymbol();
            if (!sym) { ui.showToast('اكتب symbol أولاً', 'error'); return; }
            storage.clearManual(sym);
            fillForm(null);
            ui.showToast('تم مسح القيم لهذا السهم', 'success');
        });
    } catch(e) {
        // ignore
    }
});


// Normalize symbol input (US + SA)
// - "2222" => "2222.SR"
// - "tasi:2222" => "2222.SR"
// - keep "AAPL", "2222.SR" as-is
function normalizeSymbol(raw) {
    let s = String(raw || "").trim().toUpperCase();
    s = s.replace(/\s+/g, "");
    if (!s) return "";
    if (s.includes(":")) {
        const parts = s.split(":").filter(Boolean);
        s = parts[parts.length - 1] || s;
    }
    if (/^\d{3,5}$/.test(s)) return `${s}.SR`;
    return s;
}

function setMarketData(data) {
    window.marketSentinel.marketData = data;
    const summary = document.getElementById('data-summary');
    summary.innerHTML = `
        <div class="font-bold text-lg text-gray-800">${data.symbol}</div>
        <div class="text-sm">المصدر: ${data.source}</div>
        <div class="text-sm">عدد الأيام: ${data.rows.length}</div>
        <div class="text-xs mt-2 text-gray-400">من ${data.rows[0].date} إلى ${data.rows[data.rows.length-1].date}</div>
    `;
    document.getElementById('btn-run-analysis').disabled = false;
    document.getElementById('breadcrumb').classList.remove('hidden');
    document.getElementById('breadcrumb').innerHTML = `<b>${data.symbol}</b> &bull; ${data.source} &bull; ${data.rows.length} أيام`;

    try {
        const norm = normalizeMsSymbol(data.symbol);
        const meta = window.sectorHeatmapEngine ? sectorHeatmapEngine.getMetaForSymbol(norm) : null;
        const sector = meta?.sector || (window.sectorHeatmapEngine ? sectorHeatmapEngine.getSectorForSymbol(norm) : null);
        if (sector) {
            const refs = loadSectorReferenceMap();
            if (refs[sector]) setSectorStatus(`القطاع المحدد: ${sector} — يوجد مرجع قطاع محفوظ وجاهز للمقارنة.`, 'success');
            else setSectorStatus(`القطاع المحدد: ${sector} — يمكنك الآن رفع ملف Investing اليومي أو ملفات قياديات القطاع.`, 'info');
        } else {
            setSectorStatus('لم يتم التعرف على قطاع السهم بعد.', 'error');
        }
    } catch(e) {}
}


function renderStockDetails(analysis) {
    document.getElementById('detail-symbol').textContent = analysis.symbol;
    document.getElementById('detail-meta').textContent = `${analysis.source} • ${analysis.range} • ${analysis.meta.lastDate}`;

    const fmt = (n) => Number.isFinite(Number(n)) ? Number(n).toFixed(2) : '-';
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

    // Trust score
    const trust = analysis.trust || { score: 0, probability: 0, confidenceBand: '-', light: '⚪', breakdown: [], warnings: [] };
    document.getElementById('trust-score-val').textContent = Number(trust.score ?? 0);
    document.getElementById('trust-score-val').className = `text-4xl font-bold ${Number(trust.score) >= 75 ? 'text-success' : Number(trust.score) >= 50 ? 'text-warning' : 'text-danger'}`;
    document.getElementById('trust-light').textContent = trust.light || '⚪';
    setTxt('trust-probability-val', `${Number(trust.probability ?? trust.score ?? 0)}%`);
    setTxt('trust-band-val', String(trust.confidenceBand || '-'));

    const breakdownWrap = document.getElementById('trust-breakdown-wrap');
    const breakdownBox = document.getElementById('trust-breakdown');
    const warningsWrap = document.getElementById('trust-warnings-wrap');
    const warningsBox = document.getElementById('trust-warnings');

    const breakdown = Array.isArray(trust.breakdown) ? trust.breakdown.slice() : [];
    const strongestPos = breakdown.filter(x => Number(x?.points) > 0).sort((a,b)=>Number(b.points)-Number(a.points))[0] || null;
    const strongestNeg = breakdown.filter(x => Number(x?.points) < 0).sort((a,b)=>Number(a.points)-Number(b.points))[0] || null;

    if (breakdownBox && breakdownWrap) {
        const items = [];
        if (strongestPos) items.push(`<div>• أقوى عامل إيجابي: <span class="font-bold">${strongestPos.reason || strongestPos.source}</span> (${strongestPos.points > 0 ? '+' : ''}${strongestPos.points})</div>`);
        if (strongestNeg) items.push(`<div>• أقوى عامل سلبي: <span class="font-bold">${strongestNeg.reason || strongestNeg.source}</span> (${strongestNeg.points})</div>`);
        if (!items.length && breakdown.length) items.push(`<div>• المساهمات متاحة لكن بدون عوامل بارزة.</div>`);
        if (items.length) {
            breakdownWrap.classList.remove('hidden');
            breakdownBox.innerHTML = items.join('');
        } else {
            breakdownWrap.classList.add('hidden');
            breakdownBox.innerHTML = '';
        }
    }

    const warnings = Array.isArray(trust.warnings) ? trust.warnings.filter(Boolean) : [];
    if (warningsBox && warningsWrap) {
        if (warnings.length) {
            warningsWrap.classList.remove('hidden');
            warningsBox.innerHTML = warnings.slice(0,3).map(w => `<div>• ${w}</div>`).join('');
        } else {
            warningsWrap.classList.add('hidden');
            warningsBox.innerHTML = '';
        }
    }

    // القرار
    const decision = analysis.decision || decisionEngine.getDecision(analysis);
    const decisionMode = String(decision.decision || decision.normalizedTag || 'UNAVAILABLE').toUpperCase();
    const decisionLabelMap = {
        BUY: 'BUY — شراء',
        ACCUMULATE: 'ACCUMULATE — زيادة كمية',
        WATCH: 'WATCH — مراقبة',
        REDUCE: 'REDUCE — تخفيف',
        EXIT: 'EXIT — خروج',
        UNAVAILABLE: 'UNAVAILABLE — غير متاح'
    };
    document.getElementById('decision-label').textContent = decisionLabelMap[decisionMode] || decision.label || decisionMode;
    document.getElementById('decision-card').className = `bg-white p-6 rounded-xl shadow-sm border-2 ${decision.colorClass || ''}`;

    const reasonsContainer = document.getElementById('decision-reasons');
    const decisionReasons = Array.isArray(decision.reasons) ? decision.reasons : (decision.reason ? [decision.reason] : []);
    reasonsContainer.innerHTML = decisionReasons.map(r => `<div class="flex items-center gap-2"><span class="text-accent">•</span> ${r}</div>`).join('');

    // Trade Guidance
    const tg = analysis.tradeGuidance || null;
    const tgWrap = document.getElementById('trade-guidance-summary');
    if (tg && tgWrap) {
        tgWrap.classList.remove('hidden');
        setTxt('tg-signal', tg.title || tg.mode || '-');
        setTxt('tg-probability', `${Number(trust.probability ?? trust.score ?? 0)}%`);
        setTxt('tg-note', tg.note || '-');

        const hideTargets = (hide) => ['tg-target1','tg-target2','tg-target3','trade-target1','trade-target2','trade-target3'].forEach(id => {
            const el = document.getElementById(id);
            if (el && el.parentElement) el.parentElement.style.display = hide ? 'none' : '';
        });

        const updateSummaryAndDetails = () => {
            const mode = String(tg.mode || 'UNAVAILABLE').toUpperCase();
            setTxt('trade-risk-level', tg.riskLevel || '-');
            setTxt('trade-window', tg.movementWindow || '-');
            setTxt('trade-guidance-note', tg.note || '-');

            const tgTrend = document.getElementById('trade-trend-link');
            const tgVol = document.getElementById('trade-volatility-link');
            if (tgTrend) tgTrend.textContent = analysis?.context?.regime || '-';
            if (tgVol) tgVol.textContent = analysis?.context?.atrRatio != null ? (Number(analysis.context.atrRatio).toFixed(3)) : '-';
            const sumTrend = document.getElementById('tg-trend-link');
            const sumVol = document.getElementById('tg-vol-link');
            if (sumTrend) sumTrend.textContent = analysis?.context?.regime || '-';
            if (sumVol) sumVol.textContent = analysis?.context?.atrRatio != null ? (Number(analysis.context.atrRatio).toFixed(3)) : '-';

            if (mode === 'BUY' || mode === 'ACCUMULATE') {
                hideTargets(false);
                const entryText = `${fmt(tg.entryZone?.low)} – ${fmt(tg.entryZone?.high)}`;
                setTxt('tg-entry-label', 'Entry Zone');
                setTxt('tg-entry', entryText);
                setTxt('tg-stop', fmt(tg.stopLoss));
                setTxt('tg-window', tg.movementWindow || '-');
                setTxt('tg-risk', tg.riskLevel || '-');

                setTxt('trade-entry-label', 'Entry Zone');
                setTxt('trade-entry-zone', entryText);
                setTxt('trade-probability', `${Number(trust.probability ?? trust.score ?? 0)}%`);
                setTxt('trade-target1', fmt(tg.targets?.[0]?.value));
                setTxt('trade-target2', fmt(tg.targets?.[1]?.value));
                setTxt('trade-target3', fmt(tg.targets?.[2]?.value));
                setTxt('trade-stop-loss', fmt(tg.stopLoss));

                setTxt('tg-target1', fmt(tg.targets?.[0]?.value));
                setTxt('tg-target2', fmt(tg.targets?.[1]?.value));
                setTxt('tg-target3', fmt(tg.targets?.[2]?.value));
            } else if (mode === 'WATCH') {
                hideTargets(true);
                const monitorText = `${fmt(tg.monitoringZone?.low)} – ${fmt(tg.monitoringZone?.high)}`;
                setTxt('tg-entry-label', 'Monitoring Zone');
                setTxt('tg-entry', monitorText);
                setTxt('tg-stop', fmt(tg.invalidationLevel));
                setTxt('tg-window', tg.movementWindow || '-');
                setTxt('tg-risk', tg.riskLevel || '-');

                setTxt('trade-entry-label', 'Monitoring Zone');
                setTxt('trade-entry-zone', monitorText);
                setTxt('trade-probability', `${Number(trust.probability ?? trust.score ?? 0)}%`);
                setTxt('trade-stop-loss', fmt(tg.invalidationLevel));
                setTxt('trade-target1', fmt(tg.confirmationLevel));
                setTxt('trade-target2', '-');
                setTxt('trade-target3', '-');

                setTxt('tg-target1', fmt(tg.confirmationLevel));
                setTxt('tg-target2', '-');
                setTxt('tg-target3', '-');
            } else if (mode === 'REDUCE') {
                hideTargets(true);
                const reduceText = `${fmt(tg.entryZone?.low)} – ${fmt(tg.entryZone?.high)}`;
                setTxt('tg-entry-label', 'Reduce Zone');
                setTxt('tg-entry', reduceText);
                setTxt('tg-stop', fmt(tg.protection));
                setTxt('tg-window', tg.movementWindow || '-');
                setTxt('tg-risk', tg.riskLevel || '-');

                setTxt('trade-entry-label', 'Reduce Zone');
                setTxt('trade-entry-zone', reduceText);
                setTxt('trade-probability', `${Number(trust.probability ?? trust.score ?? 0)}%`);
                setTxt('trade-stop-loss', fmt(tg.protection));
                setTxt('trade-target1', fmt(tg.invalidationLevel));
                setTxt('trade-target2', '-');
                setTxt('trade-target3', '-');

                setTxt('tg-target1', fmt(tg.invalidationLevel));
                setTxt('tg-target2', '-');
                setTxt('tg-target3', '-');
            } else if (mode === 'EXIT') {
                hideTargets(true);
                setTxt('tg-entry-label', 'Exit Point');
                setTxt('tg-entry', fmt(tg.exitPoint));
                setTxt('tg-stop', fmt(tg.protection));
                setTxt('tg-window', tg.movementWindow || '-');
                setTxt('tg-risk', tg.riskLevel || '-');

                setTxt('trade-entry-label', 'Exit Point');
                setTxt('trade-entry-zone', fmt(tg.exitPoint));
                setTxt('trade-probability', `${Number(trust.probability ?? trust.score ?? 0)}%`);
                setTxt('trade-stop-loss', fmt(tg.protection));
                setTxt('trade-target1', '-');
                setTxt('trade-target2', '-');
                setTxt('trade-target3', '-');

                setTxt('tg-target1', '-');
                setTxt('tg-target2', '-');
                setTxt('tg-target3', '-');
            } else {
                hideTargets(true);
                setTxt('tg-entry-label', 'Status');
                setTxt('tg-entry', '-');
                setTxt('tg-stop', '-');
                setTxt('tg-window', tg.movementWindow || 'غير متاح');
                setTxt('tg-risk', tg.riskLevel || '-');

                setTxt('trade-entry-label', 'الحالة');
                setTxt('trade-entry-zone', 'غير متاح');
                setTxt('trade-probability', `${Number(trust.probability ?? trust.score ?? 0)}%`);
                setTxt('trade-stop-loss', '-');
                setTxt('trade-target1', '-');
                setTxt('trade-target2', '-');
                setTxt('trade-target3', '-');

                setTxt('tg-target1', '-');
                setTxt('tg-target2', '-');
                setTxt('tg-target3', '-');
            }
        };

        updateSummaryAndDetails();
        const gotoChart = () => { try { document.querySelector('#details-subtabs button[data-sub="d-chart"]')?.click(); } catch(e) {} };
        ['tg-trend-link','tg-vol-link','trade-trend-link','trade-volatility-link'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) btn.onclick = gotoChart;
        });
    } else if (tgWrap) {
        tgWrap.classList.add('hidden');
        ['trade-entry-zone','trade-probability','trade-target1','trade-target2','trade-target3','trade-stop-loss','trade-window','trade-risk-level','trade-guidance-note','trade-trend-link','trade-volatility-link','tg-entry','tg-target1','tg-target2','tg-target3','tg-stop','tg-window','tg-risk','tg-note','tg-probability'].forEach(id=>{ const el=document.getElementById(id); if(el) el.textContent='-'; });
    }

    const ltScoreEl = document.getElementById('liquidity-trap-score');
    const ltLabelEl = document.getElementById('liquidity-trap-label');
    const ltWrapEl = document.getElementById('liquidity-trap-summary');
    const lt = analysis.liquidityTrap || null;
    if (lt && lt.status === 'ok' && ltScoreEl && ltLabelEl && ltWrapEl) {
        ltWrapEl.classList.remove('hidden');
        ltScoreEl.textContent = lt.score;
        ltLabelEl.textContent = lt.label;
        ltLabelEl.className = `text-sm font-bold ${lt.level === 'HIGH' ? 'text-danger' : (lt.level === 'MED' ? 'text-warning' : 'text-success')}`;
    } else if (ltWrapEl) {
        ltWrapEl.classList.add('hidden');
    }

    const bsWrap = document.getElementById('bottom-strength-summary');
    const bsVal = document.getElementById('bottom-strength-val');
    const bsLabel = document.getElementById('bottom-strength-label');
    const bsReason = document.getElementById('bottom-strength-reason');
    const bs = analysis.bottomStrength || null;
    if (bs && bs.status === 'ok' && bsWrap && bsVal && bsLabel && bsReason) {
        bsWrap.classList.remove('hidden');
        bsVal.textContent = bs.score;
        bsLabel.textContent = bs.label;
        bsLabel.className = `font-bold ${bs.score >= 75 ? 'text-success' : (bs.score >= 60 ? 'text-primary' : (bs.score >= 40 ? 'text-warning' : 'text-danger'))}`;
        bsReason.textContent = (Array.isArray(bs.reasons) && bs.reasons.length) ? bs.reasons[0] : 'تحليل القاع غير متاح';
    } else if (bsWrap) {
        bsWrap.classList.add('hidden');
    }

    const csWrap = document.getElementById('candlestick-summary');
    const csLabel = document.getElementById('candlestick-label');
    const csConf = document.getElementById('candlestick-confidence');
    const csReason = document.getElementById('candlestick-reason');
    const cs = analysis.candlestickSignals || null;
    if (cs && cs.status === 'ok' && cs.top && csWrap && csLabel && csConf && csReason) {
        csWrap.classList.remove('hidden');
        const conf = Number(cs.confidence || 0);
        csLabel.textContent = cs.top.ar;
        csLabel.className = `font-bold ${conf >= 70 ? 'text-success' : (conf >= 40 ? 'text-warning' : 'text-gray-700')}`;
        csConf.textContent = `${conf}%`;
        csReason.textContent = (Array.isArray(cs.reasons) && cs.reasons.length)
            ? cs.reasons[0]
            : 'الشموع طبقة مساعدة لتأكيد التوقيت وتقليل الإشارات الكاذبة.';
    } else if (csWrap) {
        csWrap.classList.add('hidden');
    }

    const ssWrap = document.getElementById('sector-sync-summary');
    const ssLabel = document.getElementById('sector-sync-label');
    const ssScore = document.getElementById('sector-sync-score');
    const ssReason = document.getElementById('sector-sync-reason');
    const ssInline = document.getElementById('sector-sync-inline');
    const ssSector = document.getElementById('sector-name-inline');
    const ss = analysis.sectorSync || null;
    if (ss && ssWrap && ssLabel && ssScore && ssReason) {
        ssWrap.classList.remove('hidden');
        ssLabel.textContent = ss.label || 'Neutral';
        ssLabel.className = `font-bold ${ss.state === 'STRONG' ? 'text-success' : ((ss.state === 'WEAK' || ss.state === 'NEGATIVE') ? 'text-danger' : 'text-primary')}`;
        ssScore.textContent = Number(ss.score || 0);
        ssReason.textContent = ss.reason || 'لا يوجد توصيف إضافي لتوافق القطاع.';
        if (ssInline) ssInline.textContent = ss.label || '-';
        if (ssSector) ssSector.textContent = ss.sector || 'غير محدد';
    } else {
        if (ssWrap) ssWrap.classList.add('hidden');
        if (ssInline) ssInline.textContent = '-';
        if (ssSector) ssSector.textContent = '-';
    }

    const ibWrap = document.getElementById('iceberg-summary');
    const ibLabel = document.getElementById('iceberg-label');
    const ibStrength = document.getElementById('iceberg-strength');
    const ibReason = document.getElementById('iceberg-reason');
    const ibInline = document.getElementById('iceberg-inline');
    const ib = analysis.iceberg || null;
    if (ib && ibWrap && ibLabel && ibStrength && ibReason) {
        ibWrap.classList.remove('hidden');
        const detected = !!ib.found;
        ibLabel.textContent = detected ? 'Iceberg محتمل' : 'غير ظاهر';
        ibLabel.className = `font-bold ${detected ? 'text-success' : 'text-gray-700'}`;
        ibStrength.textContent = Number(ib.strength || 0);
        ibReason.textContent = (Array.isArray(ib.reasons) && ib.reasons.length) ? ib.reasons[0] : 'لا توجد إشارات قوية حاليًا.';
        if (ibInline) ibInline.textContent = detected ? 'Detected' : 'None';
    } else {
        if (ibWrap) ibWrap.classList.add('hidden');
        if (ibInline) ibInline.textContent = '-';
    }

    // Context & Engines
    document.getElementById('ctx-regime').textContent = analysis.context.regime;
    document.getElementById('liq-grade').textContent = `Grade ${analysis.liquidity.grade}`;
    document.getElementById('sm-state').textContent = analysis.smartMoney.state;

    // Indicators (new)
    try {
        const ind = analysis.indicators || {};
        const rsi = ind.rsi;
        const volRatio = ind.volRatio;
        const vwap = ind.vwap;
        const close = ind.close;
        const sma200 = analysis?.context?.lastSma200;
        const smf = analysis?.smartMoney?.state || '-';
        const cmf = ind.cmf;

        const elRsi = document.getElementById("ind-rsi");
        if (elRsi) elRsi.textContent = (rsi == null ? "-" : rsi.toFixed(1));

        const elSma200 = document.getElementById("ind-sma200");
        if (elSma200) {
            if (sma200 == null) elSma200.textContent = '-';
            else {
                const pos = (close != null && close > sma200) ? 'فوق' : 'تحت';
                elSma200.textContent = `${Number(sma200).toFixed(2)} (${pos})`;
            }
        }

        const elVwap = document.getElementById("ind-vwap");
        if (elVwap) {
            if (vwap == null || close == null) elVwap.textContent = '-';
            else {
                const pos = close > vwap ? 'فوق' : (close < vwap ? 'تحت' : 'محايد');
                const pct = vwap ? (((close - vwap) / vwap) * 100) : 0;
                elVwap.textContent = `${pos} (${pct.toFixed(2)}%)`;
            }
        }

        const elVr = document.getElementById("ind-volratio");
        if (elVr) elVr.textContent = (volRatio == null ? "-" : volRatio.toFixed(2));

        const elSmf = document.getElementById("ind-smf");
        if (elSmf) elSmf.textContent = smf;

        const elCmf = document.getElementById("ind-cmf");
        if (elCmf) elCmf.textContent = (cmf == null ? "-" : cmf.toFixed(2));
    } catch(e) {
        // ignore
    }


    // التنبيهات
    const alertsContainer = document.getElementById('alerts-container');
    const mergedAlerts = [
        ...(Array.isArray(analysis.alerts) ? analysis.alerts : []),
        ...((analysis.bottomStrength && Array.isArray(analysis.bottomStrength.alerts)) ? analysis.bottomStrength.alerts : [])
    ];
    const sortedAlerts = mergedAlerts.length
        ? [...mergedAlerts].sort((a,b)=>{
            const rank = (x)=> {
                const lv = String(x?.level||'').toUpperCase();
                return lv==='HIGH' ? 3 : (lv==='MED' || lv==='MEDIUM' ? 2 : (lv==='LOW' ? 1 : 0));
            };
            return rank(b)-rank(a);
        })
        : [];
    if(sortedAlerts.length === 0) {
        alertsContainer.innerHTML = `<div class="text-success text-sm p-3 bg-green-50 rounded">لا توجد تنبيهات حالياً.</div>`;
    } else {
        alertsContainer.innerHTML = sortedAlerts.map(a => `
            <div class="p-3 rounded-lg border ${a.level === 'HIGH' ? 'bg-red-50 border-red-200' : a.level === 'MED' ? 'bg-yellow-50 border-yellow-200' : 'bg-blue-50 border-blue-200'}">
                <div class="flex justify-between items-center">
                    <span class="font-bold">${a.id}: ${a.title}</span>
                    <span class="text-xs px-2 py-1 rounded ${a.level === 'HIGH' ? 'bg-red-100 text-red-800' : a.level === 'MED' ? 'bg-yellow-100 text-yellow-800' : 'bg-blue-100 text-blue-800'}">${a.level}</span>
                </div>
                <div class="text-sm mt-1 text-gray-600">${a.detail}</div>
            </div>
        `).join('');
    }
}
function bindSaveExportButtons(){
    const saveButton = document.getElementById("saveAnalysisButton");
    const btnExport = document.getElementById("btnExportAnalysis");
    const clearButton = document.getElementById("btnClearHistory");

    if(saveButton){
        saveButton.addEventListener("click", ()=>{
            if(!window.lastAnalysis){ ui.showToast("لا يوجد تحليل لحفظه", "error"); return; }
            pushHistory(window.lastAnalysis);
            renderHistory();
            ui.showToast("تم حفظ التحليل", "success");
        });
    }
    if(btnExport){
        btnExport.addEventListener("click", ()=>{
            if(!window.lastAnalysis){ ui.showToast("لا يوجد تحليل لتصديره", "error"); return; }
            downloadJSON(window.lastAnalysis, `${window.lastAnalysis.symbol}_analysis.json`);
        });
    }
    if(clearButton){
        clearButton.addEventListener("click", ()=>{
            localStorage.removeItem(HISTORY_KEY);
            renderHistory();
            ui.showToast("تم مسح السجل", "success");
        });
    }
}


function initStockDetailsSubtabs(){
    const bar = document.getElementById("details-subtabs");
    if(!bar) return;

    function show(id){
        document.querySelectorAll(".details-section").forEach(s=>{
            if(s.id === id) s.classList.remove("hidden");
            else s.classList.add("hidden");
        });

        bar.querySelectorAll("button[data-sub]").forEach(b=>{
            const active = b.getAttribute("data-sub") === id;
            b.classList.toggle("bg-gray-900", active);
            b.classList.toggle("text-white", active);
        });
    }

    bar.addEventListener("click", (e)=>{
        const btn = e.target.closest("button[data-sub]");
        if(!btn) return;
        show(btn.getAttribute("data-sub"));
    });

    show("d-decision");
}



// إعادة رسم رادار المحفظة عند فتح الصفحة
try{
  document.addEventListener("click", (e)=>{
    const btn = e.target && e.target.closest ? e.target.closest(".tab-btn") : null;
    if(!btn) return;
    const t = btn.getAttribute("data-target");
    if(t === "view-portfolioRadar"){
      setTimeout(()=>{ try{ if(window.advancedUI) advancedUI.renderPortfolioRadar(); } catch(e){} }, 50);
    }
  });
}catch(e){}


// إعادة رسم صفحة إدارة المخاطر عند فتحها
try{
  document.addEventListener("click", (e)=>{
    const btn = e.target && e.target.closest ? e.target.closest(".tab-btn") : null;
    if(!btn) return;
    const t = btn.getAttribute("data-target");
    if(t === "view-riskcontrols"){
      setTimeout(()=>{ try{ if(window.advancedUI && window.lastAnalysis) advancedUI.renderRiskControls(window.lastAnalysis); } catch(e){} }, 50);
    }
  });
}catch(e){}

// إعادة رسم صفحة فخ السيولة عند فتحها
try{
  document.addEventListener("click", (e)=>{
    const btn = e.target && e.target.closest ? e.target.closest(".tab-btn") : null;
    if(!btn) return;
    const t = btn.getAttribute("data-target");
    if(t === "view-liquiditytrap"){
      setTimeout(()=>{ try{ if(window.advancedUI && window.lastAnalysis) advancedUI.renderLiquidityTrap(window.lastAnalysis); } catch(e){} }, 50);
    }
  });
}catch(e){}


window.appActions = window.appActions || {};

window.appActions.quickAnalyze = async function(symbol){
  const sym = (window.fetchLiveEngine ? fetchLiveEngine.normalizeSymbol(symbol) : String(symbol||"").trim().toUpperCase());
  if(!sym) return;

  try{
    if(window.advancedUI && advancedUI.renderFetchLiveStatus){
      advancedUI.renderFetchLiveStatus(`جارِ جلب بيانات ${sym}...`, "info");
    }

    const rangeEl = document.getElementById("fetchlive-range");
    const intervalEl = document.getElementById("fetchlive-interval");
    const range = rangeEl ? rangeEl.value : "6mo";
    const interval = intervalEl ? intervalEl.value : "1d";

    const chart = await fetchLiveEngine.fetchChart(sym, range, interval);
    const rows = fetchLiveEngine.yahooToRows(chart);

    window.marketData = {
      symbol: sym,
      source: `Yahoo Live (${range}/${interval})`,
      rows,
      meta: { timestamp: new Date().toISOString() }
    };
    window.marketSentinel.marketData = window.marketData;

    const mainSym = document.getElementById("symbol-input");
    if(mainSym) mainSym.value = sym;

    if(window.analysisEngine && typeof analysisEngine.run === "function"){
      window.lastAnalysis = analysisEngine.run(window.marketData);
                refreshAllModules(window.lastAnalysis);

      if(typeof renderStockDetails === "function"){
        renderStockDetails(window.lastAnalysis);
      } else if(typeof renderDetails === "function"){
        renderDetails(window.lastAnalysis);
      } else if(typeof renderStockDetails === "function"){
        renderStockDetails(window.lastAnalysis);
      }

      try{
        const detailTabBtn = document.getElementById("tab-details");
        if(detailTabBtn){
          detailTabBtn.classList.remove("hidden");
          detailTabBtn.click();
        }
      }catch(e){}

      try{
        if(window.advancedUI && advancedUI.renderFetchLiveStatus){
          advancedUI.renderFetchLiveStatus(`تم جلب وتحليل ${sym} بنجاح.`, "success");
        }
      }catch(e){}
    }else{
      throw new Error("محرك التحليل غير متاح");
    }
  }catch(err){
    try{
      if(window.advancedUI && advancedUI.renderFetchLiveStatus){
        advancedUI.renderFetchLiveStatus(`فشل الجلب: ${err.message}`, "error");
      }
    }catch(e){}
    console.error(err);
    alert(`فشل جلب البيانات المباشرة للسهم ${sym}: ${err.message}`);
  }
};

document.addEventListener("DOMContentLoaded", ()=>{
  const btn = document.getElementById("btn-fetch-live");
  if(btn){
    btn.addEventListener("click", async ()=>{
      const inp = document.getElementById("quick-symbol") || document.getElementById("portfolio-symbol") || document.getElementById("symbol-input");
      const sym = inp ? inp.value : "";
      await window.appActions.quickAnalyze(sym);
    });
  }
});
