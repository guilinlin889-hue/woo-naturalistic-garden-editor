/**
 * Batch import helpers — CSV / Excel → normalized plant rows
 */
const PlantImport = (() => {
  const HEADER_MAP = {
    name: ["中文名", "中文名称", "植物名称", "植物名", "苗木名称", "苗木名", "种名", "名称", "品名", "name", "plant", "species"],
    latin: ["拉丁名", "学名", "latin", "scientific"],
    cultivar: ["品种", "品种名", "商品名", "cultivar"],
    cat: ["类别", "类型", "分类", "生活型类别", "cat", "category"],
    habit: ["常绿落叶", "常绿/落叶", "习性", "habit"],
    life: ["生活型", "life"],
    h: ["成型高度", "高度", "冠高", "height", "h"],
    flower: ["花期", "flower"],
    color: ["花色", "花色/观赏色", "color"],
    use: ["用途", "推荐用途", "use"],
    note: ["备注", "说明", "note"],
    traitNote: ["特色应用备注", "特色备注"],
    traits: ["特色应用", "特色", "标签", "traits"],
    size: ["规格", "规格档", "规格名称", "苗木规格", "size", "spec"],
    price: ["单价", "价格", "报价", "苗价", "price"],
    specs: ["规格价", "规格报价", "多规格"]
  };

  function normKey(k) {
    return String(k || "")
      .replace(/^\uFEFF/, "")
      .trim()
      .toLowerCase()
      .replace(/[\s　_\-–—/／|｜()（）\[\]【】]/g, "");
  }

  function headerMatches(alias, header) {
    const a = normKey(alias);
    const h = normKey(header);
    if (!a || !h) return false;
    if (a === h) return true;
    // 过短别名只允许精确匹配，避免误伤
    if (a.length < 2) return false;
    if (h.includes(a)) return true;
    return false;
  }

  function mapHeader(headers) {
    const mapped = {};
    headers.forEach((h, idx) => {
      Object.entries(HEADER_MAP).forEach(([field, aliases]) => {
        if (mapped[field] != null) return;
        if (aliases.some((a) => headerMatches(a, h))) mapped[field] = idx;
      });
    });
    return mapped;
  }

  function scoreHeaderRow(cells) {
    const map = mapHeader((cells || []).map((c) => String(c || "").trim()));
    let score = 0;
    if (map.name != null) score += 5;
    if (map.size != null) score += 4;
    if (map.latin != null) score += 2;
    if (map.cat != null) score += 2;
    if (map.price != null) score += 2;
    if (map.specs != null) score += 2;
    ["habit", "h", "flower", "color", "use", "note", "traits"].forEach((k) => {
      if (map[k] != null) score += 1;
    });
    return { score, map };
  }

  /** 跳过标题行，自动找表头所在行 */
  function findHeaderRow(matrix) {
    const limit = Math.min(matrix.length, 12);
    let best = { idx: 0, score: -1, map: {} };
    for (let i = 0; i < limit; i++) {
      const cells = (matrix[i] || []).map((c) => String(c || "").trim());
      if (!cells.some(Boolean)) continue;
      const { score, map } = scoreHeaderRow(cells);
      if (score > best.score) best = { idx: i, score, map, headers: cells };
    }
    return best;
  }

  function detectDelimiter(text) {
    const first = String(text || "").split(/\r?\n/).find((l) => l.trim()) || "";
    const commas = (first.match(/,/g) || []).length;
    const semis = (first.match(/;/g) || []).length;
    const tabs = (first.match(/\t/g) || []).length;
    if (tabs >= commas && tabs >= semis && tabs > 0) return "\t";
    if (semis > commas) return ";";
    return ",";
  }

  function parseCSV(text) {
    const raw = String(text || "").replace(/^\uFEFF/, "");
    const delim = detectDelimiter(raw);
    const rows = [];
    let i = 0;
    let cur = "";
    let row = [];
    let inQ = false;
    while (i < raw.length) {
      const ch = raw[i];
      if (inQ) {
        if (ch === '"') {
          if (raw[i + 1] === '"') { cur += '"'; i += 2; continue; }
          inQ = false; i += 1; continue;
        }
        cur += ch; i += 1; continue;
      }
      if (ch === '"') { inQ = true; i += 1; continue; }
      if (ch === delim) { row.push(cur); cur = ""; i += 1; continue; }
      if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && raw[i + 1] === "\n") i += 1;
        row.push(cur); cur = "";
        if (row.some((c) => String(c).trim() !== "")) rows.push(row);
        row = []; i += 1; continue;
      }
      cur += ch; i += 1;
    }
    row.push(cur);
    if (row.some((c) => String(c).trim() !== "")) rows.push(row);
    return rows;
  }

  function sheetToMatrix(workbook) {
    if (typeof XLSX === "undefined") throw new Error("未加载 Excel 解析库，请改用 CSV，或检查网络后重试");
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
  }

  async function readFileMatrix(file) {
    const name = (file.name || "").toLowerCase();
    if (name.endsWith(".csv") || name.endsWith(".txt")) {
      return parseCSV(await file.text());
    }
    if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
      const buf = await file.arrayBuffer();
      if (typeof XLSX === "undefined") {
        throw new Error("当前无法解析 Excel。请另存为 CSV 后再导入，或刷新页面后重试。");
      }
      const wb = XLSX.read(buf, { type: "array" });
      return sheetToMatrix(wb);
    }
    // try csv text
    return parseCSV(await file.text());
  }

  function parseTraits(text) {
    const labels = PlantVault.TRAITS.map((t) => t.label);
    const out = [];
    String(text || "").split(/[;；,，|/、\s]+/).forEach((part) => {
      const p = part.trim();
      if (!p) return;
      const hit = PlantVault.TRAITS.find((t) => t.label === p || t.id === p);
      if (hit) out.push(hit.id);
      else {
        const soft = PlantVault.TRAITS.find((t) => p.includes(t.label));
        if (soft) out.push(soft.id);
      }
    });
    return PlantVault.normalizeTraits(out);
  }

  function matrixToRows(matrix) {
    if (!matrix || !matrix.length) return [];
    const found = findHeaderRow(matrix);
    const headers = found.headers || (matrix[0] || []).map((h) => String(h || "").trim());
    const map = found.map || mapHeader(headers);
    if (map.name == null && map.size == null) {
      const preview = headers.filter(Boolean).slice(0, 8).join("、") || "(空)";
      throw new Error(
        `未识别到「中文名」或「规格」列。当前表头为：${preview}。请先点「下载导入模板」，或把名称列改成「中文名」后再导入。`
      );
    }

    // 规格价专用：多行同名
    const byName = new Map();
    const start = (found.idx != null ? found.idx : 0) + 1;

    for (let r = start; r < matrix.length; r++) {
      const cells = matrix[r] || [];
      const get = (field) => {
        const idx = map[field];
        return idx == null ? "" : String(cells[idx] ?? "").trim();
      };
      const name = get("name");
      if (!name) continue; // 规格价行也必须带中文名

      if (!byName.has(name)) {
        byName.set(name, {
          name,
          latin: get("latin"),
          cultivar: get("cultivar"),
          cat: get("cat"),
          habit: get("habit"),
          life: get("life"),
          h: get("h"),
          flower: get("flower"),
          color: get("color"),
          use: get("use"),
          note: get("note"),
          traitNote: get("traitNote"),
          traits: parseTraits(get("traits")),
          specs: []
        });
      }
      const row = byName.get(name);
      // fill empty meta from later rows
      ["latin", "cultivar", "cat", "habit", "life", "h", "flower", "color", "use", "note", "traitNote"].forEach((k) => {
        if (!row[k] && get(k)) row[k] = get(k);
      });
      if (!row.traits.length && get("traits")) row.traits = parseTraits(get("traits"));

      const blob = get("specs");
      if (blob) row.specs.push(...PlantVault.parseSpecBlob(blob));

      const size = get("size");
      const priceRaw = get("price");
      if (size || priceRaw) {
        row.specs.push({
          size: size || "默认规格",
          price: priceRaw === "" ? null : Number(priceRaw)
        });
      }
    }

    return [...byName.values()].map((row) => {
      const cat = PlantVault.inferCategory(row);
      const habit = PlantVault.inferHabit(row, cat);
      const kind = PlantVault.specKindForCat(cat);
      const specs = PlantVault.normalizeSpecs(
        (row.specs || []).map((s) => ({ ...s, kind }))
      );
      return {
        ...row,
        cat,
        habit,
        life: row.life || cat,
        specs,
        catInferred: !PlantVault.normalizeCat(row.cat)
      };
    });
  }

  function templateCSV() {
    const headers = ["中文名", "拉丁名", "类别", "常绿落叶", "成型高度", "花期", "花色", "推荐用途", "备注", "特色应用", "规格", "单价"];
    const samples = [
      ["松果菊", "Echinacea purpurea", "宿根草本", "落叶(宿根)", "0.6-1m", "6-9月", "紫粉", "花境", "耐热耐旱", "生物友好;蜜源植物", "1加仑", "28"],
      ["松果菊", "", "", "", "", "", "", "", "", "", "3加仑", "48"],
      ["香樟", "Cinnamomum camphora", "乔木", "常绿", "12-20m", "4-5月", "黄绿", "庭荫", "上海常用骨干", "芳香植物;原生品种", "H2.5-3m", "680"],
      ["细叶芒", "", "观赏草", "", "1-1.5m", "8-10月", "银白", "花境织理", "", "生物友好", "1加仑=32;3加仑=55", ""]
    ];
    const lines = [headers, ...samples].map((r) =>
      r.map((c) => {
        const s = String(c ?? "");
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      }).join(",")
    );
    return "\uFEFF" + lines.join("\n");
  }

  function specsTemplateCSV() {
    const headers = ["中文名", "规格", "单价", "备注"];
    const samples = [
      ["松果菊", "1加仑", "28", ""],
      ["松果菊", "3加仑", "48", ""],
      ["海桐", "H1-1.2m", "45", "球类"],
      ["海桐", "H1.5-2m", "85", ""]
    ];
    const lines = [headers, ...samples].map((r) => r.join(","));
    return "\uFEFF" + lines.join("\n");
  }

  return { readFileMatrix, matrixToRows, templateCSV, specsTemplateCSV, parseCSV, mapHeader };
})();
