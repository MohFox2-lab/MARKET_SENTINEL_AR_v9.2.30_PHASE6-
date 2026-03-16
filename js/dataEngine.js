const dataEngine = {
    getColumnMapping: function() {
        return {
            date: [
                "date", "time", "timestamp", "datetime", "day", "trading date",
                "التاريخ", "تاريخ"
            ],
            open: [
                "open", "opening", "open price", "open_price", "opening price",
                "سعر الفتح", "الفتح", "فتح"
            ],
            high: [
                "high", "highest", "high price", "session high",
                "الأعلى", "اعلى", "أعلى", "اعلى سعر"
            ],
            low: [
                "low", "lowest", "low price", "session low",
                "الأدنى", "ادنى", "أدنى", "ادنى سعر"
            ],
            close: [
                "close", "closing", "close price", "close_price", "last", "last price", "price",
                "الإغلاق", "الاغلاق", "السعر", "آخر سعر", "اخر سعر"
            ],
            volume: [
                "volume", "vol", "trade volume", "trading volume", "trade_volume",
                "qty", "quantity", "shares traded",
                "الحجم", "الكمية", "حجم التداول", "حجم"
            ],
            changePct: [
                "change %", "change%", "chg %", "chg%", "percent change", "pct change",
                "daily change %", "change percent",
                "التغير %", "التغير%", "التغيير %", "التغيير%", "نسبة التغير", "التغير", "التغيير", "التغير اليومي"
            ]
        };
    },

    sanitizeHeader: function(v) {
        return String(v || "")
            .replace(/[‎‏‪-‮]/g, "")
            .replace(/[ً-ٰٟ]/g, "")
            .replace(/[_\-]+/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
    },

    detectDelimiter: function(line) {
        const sample = String(line || "");
        const candidates = [",", ";", "\t", "|"];
        let best = ",";
        let bestCount = -1;
        for (const d of candidates) {
            const count = this.countDelimiterOutsideQuotes(sample, d);
            if (count > bestCount) {
                bestCount = count;
                best = d;
            }
        }
        return best;
    },

    countDelimiterOutsideQuotes: function(line, delimiter) {
        let inQ = false;
        let count = 0;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQ && line[i + 1] === '"') { i++; continue; }
                inQ = !inQ;
            } else if (ch === delimiter && !inQ) {
                count++;
            }
        }
        return count;
    },

    splitLine: function(line, delimiter) {
        const res = [];
        let cur = "";
        let inQ = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
                else inQ = !inQ;
            } else if (ch === delimiter && !inQ) {
                res.push(cur);
                cur = "";
            } else {
                cur += ch;
            }
        }
        res.push(cur);
        return res;
    },

    parseNumberValue: function(v) {
        if (v === null || v === undefined) return NaN;
        let s = String(v).trim();
        if (!s) return NaN;

        s = s
            .replace(/[‎‏‪-‮]/g, "")
            .replace(/٪/g, "%")
            .replace(/،/g, ",")
            .replace(/[ ]+/g, "")
            .replace(/%/g, "");

        // (1,234) negative accounting format
        if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);

        // If both comma and dot exist, assume comma thousand separator
        if (s.includes(",") && s.includes(".")) {
            s = s.replace(/,/g, "");
        } else if (s.includes(",") && !s.includes(".")) {
            // single comma may be decimal or thousands separator
            const parts = s.split(",");
            if (parts.length === 2 && parts[1].length <= 3) {
                s = parts[0] + "." + parts[1];
            } else {
                s = s.replace(/,/g, "");
            }
        }

        const compact = s.match(/^(-?\d+(?:\.\d+)?)([KMB])$/i);
        if (compact) {
            const n = parseFloat(compact[1]);
            const unit = compact[2].toUpperCase();
            const mul = unit === "K" ? 1e3 : unit === "M" ? 1e6 : 1e9;
            return n * mul;
        }

        const n = parseFloat(s);
        return Number.isFinite(n) ? n : NaN;
    },

    normalizeDateValue: function(v) {
        let s = String(v || "").replace(/[‎‏‪-‮]/g, "").trim();
        if (!s) return "";

        // dd/mm/yyyy or mm/dd/yyyy: leave as detected by Date if ambiguous, but normalize common yahoo export
        const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (slash) {
            const a = slash[1].padStart(2, "0");
            const b = slash[2].padStart(2, "0");
            const yyyy = slash[3];
            // Yahoo historical export commonly month/day/year in English locale; Tadawul local files often day/month/year.
            // We choose a stable heuristic: if first token > 12 => dd/mm/yyyy, else month/day/yyyy.
            if (parseInt(a, 10) > 12) return `${yyyy}-${b}-${a}`;
            return `${yyyy}-${a}-${b}`;
        }

        const d = new Date(s);
        if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
        return s;
    },

    findColumnIndex: function(headers, aliases) {
        let idx = headers.findIndex(h => aliases.includes(this.sanitizeHeader(h)));
        if (idx !== -1) return idx;
        return headers.findIndex(h => {
            const sh = this.sanitizeHeader(h);
            return aliases.some(alias => sh.includes(this.sanitizeHeader(alias)));
        });
    },

    pickColumnValue: function(obj, aliases) {
        const keys = Object.keys(obj || {});
        for (const k of keys) {
            if (aliases.includes(this.sanitizeHeader(k))) return obj[k];
        }
        for (const k of keys) {
            const nk = this.sanitizeHeader(k);
            if (aliases.some(alias => nk.includes(this.sanitizeHeader(alias)))) return obj[k];
        }
        return undefined;
    },

    detectSourceType: function(headers, fileName) {
        const h = (headers || []).map(x => this.sanitizeHeader(x));
        const name = String(fileName || "").toLowerCase();

        if (name.includes("tadawul") || h.some(v => v.includes("التاريخ") || v.includes("الإغلاق"))) return "TADAWUL";
        if (name.includes("invest") || h.some(v => v.includes("change %") || v.includes("change%"))) return "INVESTING";
        if (name.includes("yahoo") || h.some(v => v === "date" || v === "open")) return "YAHOO";
        return "GENERIC_CSV";
    },

    getMissingColumnsError: function() {
        return "تعذر التعرف على أعمدة البيانات الأساسية. المطلوب: التاريخ + الفتح + الأعلى + الأدنى + الإغلاق + الحجم.";
    },

    normalizeRowContract: function(row) {
        const date = this.normalizeDateValue(row.date);
        const open = this.parseNumberValue(row.open);
        const high = this.parseNumberValue(row.high);
        const low = this.parseNumberValue(row.low);
        const close = this.parseNumberValue(row.close);
        const volume = this.parseNumberValue(row.volume);

        if (!date || !Number.isFinite(close)) return null;

        const safeOpen = Number.isFinite(open) ? open : close;
        const safeHigh = Number.isFinite(high) ? high : close;
        const safeLow = Number.isFinite(low) ? low : close;
        const safeVol = Number.isFinite(volume) ? volume : 0;

        return {
            date,
            open: safeOpen,
            high: safeHigh,
            low: safeLow,
            close,
            volume: safeVol,
            // backward compatibility
            فتح: safeOpen
        };
    },

    buildContract: function({ ok, rows = [], sourceType = "UNKNOWN", sectorRows = null, warnings = [], errors = [] }) {
        return { ok, rows, sourceType, sectorRows, warnings, errors };
    },

    parseCSVContract: function(csvText, fileName = "") {
        const lines = String(csvText || "").split(/\r?\n/).filter(l => l.trim().length);
        if (!lines.length) {
            return this.buildContract({ ok: false, errors: ["ملف CSV فارغ أو غير صالح"] });
        }

        const delimiter = this.detectDelimiter(lines[0]);
        const rawHeaders = this.splitLine(lines[0], delimiter).map(h => h.trim());
        const headers = rawHeaders.map(h => this.sanitizeHeader(h));
        const sourceType = this.detectSourceType(rawHeaders, fileName);
        const map = this.getColumnMapping();

        let dateIdx = this.findColumnIndex(headers, map.date);
        let openIdx = this.findColumnIndex(headers, map.open);
        let highIdx = this.findColumnIndex(headers, map.high);
        let lowIdx = this.findColumnIndex(headers, map.low);
        let closeIdx = this.findColumnIndex(headers, map.close);
        let volIdx = this.findColumnIndex(headers, map.volume);
        const changeIdx = this.findColumnIndex(headers, map.changePct);

        let startIndex = 1;
        const warnings = [];

        // Yahoo historical export without header: 6 columns date,open,high,low,close,volume
        const looksHeaderlessOHLCV =
            (dateIdx < 0 || closeIdx < 0) &&
            rawHeaders.length === 6 &&
            this.normalizeDateValue(rawHeaders[0]) &&
            Number.isFinite(this.parseNumberValue(rawHeaders[1])) &&
            Number.isFinite(this.parseNumberValue(rawHeaders[4]));

        if (looksHeaderlessOHLCV) {
            dateIdx = 0; openIdx = 1; highIdx = 2; lowIdx = 3; closeIdx = 4; volIdx = 5;
            startIndex = 0;
            warnings.push("تم اكتشاف ملف OHLCV بدون رؤوس أعمدة، وتم تطبيق التعيين القياسي تلقائيًا.");
        }

        // Prevent change% from being mistaken for volume
        if (volIdx === changeIdx && volIdx >= 0) {
            volIdx = -1;
            warnings.push("تم تجاهل عمود change% كحجم تداول لتجنب خلط نسبة التغير مع الحجم.");
        }

        if (dateIdx < 0 || closeIdx < 0 || (openIdx < 0 && highIdx < 0 && lowIdx < 0)) {
            return this.buildContract({ ok: false, sourceType, warnings, errors: [this.getMissingColumnsError()] });
        }

        const rows = [];
        for (let i = startIndex; i < lines.length; i++) {
            const cols = this.splitLine(lines[i], delimiter);
            if (!cols.length) continue;

            const row = this.normalizeRowContract({
                date: cols[dateIdx],
                open: openIdx >= 0 ? cols[openIdx] : cols[closeIdx],
                high: highIdx >= 0 ? cols[highIdx] : cols[closeIdx],
                low: lowIdx >= 0 ? cols[lowIdx] : cols[closeIdx],
                close: cols[closeIdx],
                volume: volIdx >= 0 ? cols[volIdx] : 0
            });

            if (row) rows.push(row);
        }

        rows.sort((a, b) => new Date(a.date) - new Date(b.date));
        if (rows.length < 2) {
            return this.buildContract({ ok: false, sourceType, warnings, errors: ["لم يتم استخراج صفوف كافية من CSV"] });
        }

        return this.buildContract({ ok: true, rows, sourceType, warnings, errors: [] });
    },

    normalizeRowObjects: function(arr, sourceHint = "") {
        const map = this.getColumnMapping();
        const warnings = [];
        let validRowsFound = false;

        const rows = arr.map(obj => {
            const dateVal = this.pickColumnValue(obj, map.date);
            const closeVal = this.pickColumnValue(obj, map.close);
            const openVal = this.pickColumnValue(obj, map.open);
            const highVal = this.pickColumnValue(obj, map.high);
            const lowVal = this.pickColumnValue(obj, map.low);
            let volVal = this.pickColumnValue(obj, map.volume);

            // avoid mixing change% with volume
            const changeVal = this.pickColumnValue(obj, map.changePct);
            if (volVal === changeVal && volVal !== undefined) {
                volVal = 0;
                warnings.push("تم تجاهل عمود change% عند بناء volume لتجنب الخلط بين الحجم ونسبة التغير.");
            }

            if (dateVal !== undefined && closeVal !== undefined) validRowsFound = true;

            return this.normalizeRowContract({
                date: dateVal,
                open: openVal !== undefined ? openVal : closeVal,
                high: highVal !== undefined ? highVal : closeVal,
                low: lowVal !== undefined ? lowVal : closeVal,
                close: closeVal,
                volume: volVal !== undefined ? volVal : 0
            });
        }).filter(Boolean);

        const sourceType = this.detectSourceType(Object.keys(arr[0] || {}), sourceHint);
        if (!validRowsFound) {
            return this.buildContract({ ok: false, sourceType, warnings, errors: [this.getMissingColumnsError()] });
        }

        rows.sort((a, b) => new Date(a.date) - new Date(b.date));
        if (rows.length < 2) {
            return this.buildContract({ ok: false, sourceType, warnings, errors: ["البيانات أقل من الحد الأدنى المطلوب للتحليل"] });
        }

        return this.buildContract({ ok: true, rows, sourceType, warnings, errors: [] });
    },

    parseJSONContract: function(jsonText, fileName = "") {
        let data;
        try { data = JSON.parse(jsonText); }
        catch(e) { return this.buildContract({ ok: false, errors: ["JSON غير صالح"] }); }

        const arr = Array.isArray(data) ? data : (Array.isArray(data.rows) ? data.rows : null);
        if (!arr) return this.buildContract({ ok: false, errors: ["JSON يجب أن يكون Array أو يحتوي rows[]"] });

        return this.normalizeRowObjects(arr, fileName);
    },

    parseExcelContract: function(arrayBuffer, fileName = "") {
        if (typeof XLSX === "undefined") {
            return this.buildContract({ ok: false, errors: ["مكتبة Excel غير محمّلة"] });
        }

        const workbook = XLSX.read(arrayBuffer, { type: "array" });
        const firstSheet = workbook.SheetNames[0];
        if (!firstSheet) return this.buildContract({ ok: false, errors: ["ملف Excel لا يحتوي على أوراق"] });

        const sheet = workbook.Sheets[firstSheet];
        const jsonRows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        if (!Array.isArray(jsonRows) || !jsonRows.length) {
            return this.buildContract({ ok: false, errors: ["ملف Excel فارغ أو غير صالح"] });
        }

        return this.normalizeRowObjects(jsonRows, fileName);
    },

    parseCSV: function(csvText, fileName = "") {
        const contract = this.parseCSVContract(csvText, fileName);
        if (!contract.ok) throw new Error(contract.errors[0] || "تعذر قراءة CSV");
        return contract.rows;
    },

    parseJSON: function(jsonText, fileName = "") {
        const contract = this.parseJSONContract(jsonText, fileName);
        if (!contract.ok) throw new Error(contract.errors[0] || "تعذر قراءة JSON");
        return contract.rows;
    },

    parseExcelBuffer: function(arrayBuffer, fileName = "") {
        const contract = this.parseExcelContract(arrayBuffer, fileName);
        if (!contract.ok) throw new Error(contract.errors[0] || "تعذر قراءة Excel");
        return contract.rows;
    },

    loadContractFromFile: function(file) {
        return new Promise((resolve) => {
            const ext = (file?.name?.split('.').pop() || "").toLowerCase();
            const reader = new FileReader();

            reader.onload = e => {
                let contract;
                if (ext === "json") {
                    contract = this.parseJSONContract(e.target.result, file.name);
                } else if (ext === "csv" || ext === "txt") {
                    contract = this.parseCSVContract(e.target.result, file.name);
                } else if (ext === "xlsx" || ext === "xls") {
                    contract = this.parseExcelContract(e.target.result, file.name);
                } else {
                    contract = this.buildContract({ ok: false, errors: ["نوع الملف غير مدعوم. استخدم CSV أو JSON أو XLS/XLSX"] });
                }
                resolve(contract);
            };

            reader.onerror = () => resolve(this.buildContract({ ok: false, errors: ["تعذر قراءة الملف"] }));

            if (ext === "xlsx" || ext === "xls") reader.readAsArrayBuffer(file);
            else reader.readAsText(file);
        });
    },

    loadFromFile: function(file) {
        return new Promise((resolve, reject) => {
            this.loadContractFromFile(file).then(contract => {
                if (!contract.ok) reject(new Error(contract.errors[0] || "تعذر قراءة الملف"));
                else resolve(contract.rows);
            }).catch(err => reject(err));
        });
    }
};

// Multi-stock screener / sector raw parser
dataEngine.parseFileToRows = function(file) {
    return new Promise((resolve, reject) => {
        const ext = (file.name.split('.').pop() || "").toLowerCase();
        const reader = new FileReader();

        reader.onload = e => {
            try {
                let rows;
                if (ext === "json") {
                    const data = JSON.parse(e.target.result);
                    rows = Array.isArray(data) ? data : (Array.isArray(data.rows) ? data.rows : []);
                } else if (ext === "csv" || ext === "txt") {
                    const lines = String(e.target.result || "").split(/\r?\n/).filter(l => l.trim().length);
                    if (!lines.length) throw new Error("ملف CSV فارغ");
                    const delim = dataEngine.detectDelimiter(lines[0]);
                    const headers = dataEngine.splitLine(lines[0], delim).map(h => h.trim());
                    rows = [];
                    for (let i = 1; i < lines.length; i++) {
                        const cols = dataEngine.splitLine(lines[i], delim);
                        const row = {};
                        for (let c = 0; c < headers.length; c++) row[headers[c]] = (cols[c] ?? "").trim();
                        rows.push(row);
                    }
                } else if (ext === "xlsx" || ext === "xls") {
                    if (typeof XLSX === "undefined") throw new Error("مكتبة Excel غير محمّلة");
                    const workbook = XLSX.read(e.target.result, { type: "array" });
                    const firstSheet = workbook.SheetNames[0];
                    if (!firstSheet) throw new Error("ملف Excel لا يحتوي على أوراق");
                    rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: "" });
                } else {
                    throw new Error("نوع الملف غير مدعوم");
                }

                if (!Array.isArray(rows) || rows.length === 0) throw new Error("لم يتم استخراج أي صفوف من الملف");
                resolve(rows);
            } catch (err) {
                reject(err);
            }
        };

        reader.onerror = () => reject(new Error("تعذر قراءة الملف"));
        if (ext === "xlsx" || ext === "xls") reader.readAsArrayBuffer(file);
        else reader.readAsText(file);
    });
};

dataEngine.parsePercentValue = function(v) {
    if (v === null || v === undefined) return NaN;
    const s = String(v).replace(/[%٪،]/g, '').replace(/,/g, '').trim();
    if (!s) return NaN;
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : NaN;
};

dataEngine.extractSectorChangeFromRows = function(rows) {
    if (!Array.isArray(rows) || !rows.length) return null;
    const aliases = this.getColumnMapping().changePct;
    const latest = rows[rows.length - 1] || rows[0];
    const keys = Object.keys(latest || {});
    let val;
    for (const k of keys) {
        const nk = this.sanitizeHeader(k);
        if (aliases.some(a => nk === this.sanitizeHeader(a) || nk.includes(this.sanitizeHeader(a)))) {
            val = latest[k];
            break;
        }
    }
    const pct = this.parsePercentValue(val);
    if (!Number.isFinite(pct)) return null;
    return {
        mode: 'daily_change',
        dailyChangePct: pct,
        periodChangePct: pct,
        latestClose: NaN,
        rowsCount: rows.length
    };
};

dataEngine.summarizePriceRows = function(rows) {
    if (!Array.isArray(rows) || rows.length < 2) return null;
    const nrows = rows.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
    const last = nrows[nrows.length - 1];
    const prev = nrows[nrows.length - 2];
    const lookback = nrows[Math.max(0, nrows.length - 21)];
    const lastClose = Number(last.close);
    const prevClose = Number(prev.close);
    const lookbackClose = Number(lookback.close);
    if (!Number.isFinite(lastClose) || !Number.isFinite(prevClose) || prevClose === 0) return null;

    return {
        mode: 'history',
        dailyChangePct: ((lastClose - prevClose) / prevClose) * 100,
        periodChangePct: (Number.isFinite(lookbackClose) && lookbackClose !== 0)
            ? ((lastClose - lookbackClose) / lookbackClose) * 100
            : ((lastClose - prevClose) / prevClose) * 100,
        latestClose: lastClose,
        rowsCount: nrows.length,
        startDate: nrows[0].date,
        endDate: last.date
    };
};

dataEngine.analyzeSectorReferenceRows = function(rows) {
    try {
        const contract = this.normalizeRowObjects(rows, 'SECTOR_FILE');
        if (contract.ok) {
            const sum = this.summarizePriceRows(contract.rows);
            if (sum) return { ...sum, sectorRows: contract.rows, warnings: contract.warnings || [] };
        }
    } catch(e) {}
    const fallback = this.extractSectorChangeFromRows(rows);
    if (!fallback) return null;
    return { ...fallback, sectorRows: null, warnings: [] };
};

dataEngine.loadSectorReferenceFile = async function(file) {
    const rawRows = await this.parseFileToRows(file);
    const summary = this.analyzeSectorReferenceRows(rawRows);
    if (!summary) throw new Error('تعذر فهم ملف القطاع/المرجع. ارفع ملف تاريخي OHLCV أو ملف يحتوي Change %.');
    return {
        name: file.name,
        ...summary
    };
};