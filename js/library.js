/**
 * WOO Plant Vault — persistent custom plant library + project performance notes
 * Stored in localStorage, mergeable with base Shanghai list, import/export JSON.
 */
const PlantVault = (() => {
  const KEY = "woo_plant_vault_v1";

  /** 特色应用标签（可多选） */
  const TRAITS = [
    { id: "aromatic", label: "芳香植物" },
    { id: "wildlife", label: "生物友好" },
    { id: "edible", label: "可食用" },
    { id: "medicinal", label: "药用植物" },
    { id: "native", label: "原生品种" },
    { id: "nectar", label: "蜜源植物" },
    { id: "healing", label: "疗愈花园" },
    { id: "rain", label: "雨水花园" },
    { id: "roof", label: "屋顶适用" }
  ];

  const TRAIT_MAP = Object.fromEntries(TRAITS.map((t) => [t.id, t.label]));

  /** 宿根/草/地被等：花盆规格；乔灌：高度规格 */
  const POT_PRESETS = ["9cm盆", "12cm盆", "15cm盆", "1加仑", "2加仑", "3加仑", "5加仑", "7加仑"];
  const HEIGHT_PRESETS_SHRUB = ["H40-60cm", "H60-80cm", "H80-100cm", "H1-1.2m", "H1.2-1.5m", "H1.5-2m", "H2-2.5m"];
  const HEIGHT_PRESETS_TREE = ["H1.5-2m", "H2-2.5m", "H2.5-3m", "H3-3.5m", "H3.5-4m", "H4-5m", "H5-6m"];

  function uid() {
    return "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function specKindForCat(cat) {
    if (cat === "乔木" || cat === "灌木") return "height";
    return "pot"; // 宿根草本、观赏草、地被、藤本、水湿生
  }

  function specLabelForKind(kind) {
    return kind === "height" ? "高度规格" : "花盆规格";
  }

  function specPresetsForCat(cat) {
    if (cat === "乔木") return HEIGHT_PRESETS_TREE.slice();
    if (cat === "灌木") return HEIGHT_PRESETS_SHRUB.slice();
    return POT_PRESETS.slice();
  }

  /** 各类别默认报价档（无价时可先套规格骨架） */
  const DEFAULT_SPEC_PACKS = {
    乔木: [
      { size: "H2-2.5m", price: null },
      { size: "H2.5-3m", price: null },
      { size: "H3-3.5m", price: null }
    ],
    灌木: [
      { size: "H60-80cm", price: null },
      { size: "H80-100cm", price: null },
      { size: "H1-1.2m", price: null },
      { size: "H1.5-2m", price: null }
    ],
    宿根草本: [
      { size: "1加仑", price: null },
      { size: "3加仑", price: null }
    ],
    观赏草: [
      { size: "1加仑", price: null },
      { size: "3加仑", price: null }
    ],
    地被: [
      { size: "15cm盆", price: null },
      { size: "1加仑", price: null }
    ],
    藤本: [
      { size: "1加仑", price: null },
      { size: "3加仑", price: null }
    ],
    水湿生: [
      { size: "1加仑", price: null },
      { size: "3加仑", price: null }
    ]
  };

  const CAT_ALIASES = {
    乔木: ["乔木", "树", "大乔", "小乔", "庭荫", "tree"],
    灌木: ["灌木", "花灌", "绿篱", "球类", "shrub"],
    宿根草本: ["宿根", "宿根草本", "多年生", "草本", "花境", "perennial"],
    观赏草: ["观赏草", "草类", "禾草", "grass"],
    地被: ["地被", "地被植物", "铺地", "groundcover"],
    藤本: ["藤本", "攀援", "爬藤", "vine", "climber"],
    水湿生: ["水湿生", "水生", "湿生", "水缘", "aquatic"]
  };

  function normalizeCat(raw) {
    const t = String(raw || "").trim().toLowerCase();
    if (!t) return "";
    for (const [cat, aliases] of Object.entries(CAT_ALIASES)) {
      if (aliases.some((a) => t === a.toLowerCase() || t.includes(a.toLowerCase()))) return cat;
    }
    return "";
  }

  /** 根据名称/用途/备注/生活型自动归类 */
  function inferCategory(row = {}) {
    const typed = normalizeCat(row.cat || row.类别 || row.category);
    if (typed) return typed;
    const text = `${row.name || ""} ${row.latin || ""} ${row.life || ""} ${row.use || ""} ${row.note || ""} ${row.h || ""}`;
    if (/水湿|水生|湿生|再力|梭鱼草|千屈菜|黄花鸢尾|花叶芦竹|香蒲|睡莲/.test(text)) return "水湿生";
    if (/藤本|攀援|爬墙|紫藤|常春藤|络石|薜荔|凌霄|叶子花|爬山虎/.test(text) || /攀援|爬藤/.test(text)) return "藤本";
    if (/观赏草|狼尾草|细叶芒|蒲苇|针茅|羊茅|乱子草|粉黛|苔草|血草|狼尾/.test(text)) return "观赏草";
    if (/地被|麦冬|沿阶草|吉祥草|葱兰|过路黄|常夏石竹|细叶萼距花/.test(text)) return "地被";
    if (/灌木|绿篱|海桐|石楠|红花檵木|杜鹃|绣球|八仙花|栀子|茶梅|红叶石楠|金森女贞|毛鹃|荚蒾|结香|木槿|紫荆/.test(text)) return "灌木";
    if (/乔木|香樟|朴树|榉树|银杏|无患子|乌桕|枫杨|玉兰|含笑|广玉兰|乐昌|女贞(?!金森)|紫薇|樱|海棠|鸡爪槭|红枫/.test(text) || /\d+\s*-\s*\d+\s*m/.test(text) && /12|15|20|10-/.test(text)) return "乔木";
    if (/宿根|松果菊|玉簪|萱草|鼠尾草|金鸡菊|景天|鸢尾|石蒜|美人蕉|大花萱草/.test(text)) return "宿根草本";
    // 高度启发：很高偏乔木
    const mid = String(row.h || "").match(/[\d.]+/g);
    if (mid && mid.length) {
      const vals = mid.map(Number).filter((n) => !Number.isNaN(n));
      const hi = Math.max(...vals);
      if (hi >= 6) return "乔木";
      if (hi >= 1.8 && hi < 6 && /木/.test(text)) return "灌木";
      if (hi <= 0.4) return "地被";
    }
    return "宿根草本";
  }

  function inferHabit(row = {}, cat = "") {
    const raw = String(row.habit || row.常绿落叶 || "").trim();
    if (/半常绿/.test(raw)) return "半常绿";
    if (/常绿宿根/.test(raw)) return "常绿宿根";
    if (/落叶.*宿根|宿根.*落叶/.test(raw)) return "落叶(宿根)";
    if (/常绿/.test(raw)) return "常绿";
    if (/落叶/.test(raw)) return cat === "宿根草本" || cat === "观赏草" ? "落叶(宿根)" : "落叶";
    const text = `${row.name || ""} ${row.note || ""} ${row.latin || ""}`;
    if (/常绿|香樟|女贞|石楠|海桐|桂花|山茶|茶梅|麦冬|沿阶|吉祥|常春藤|广玉兰|含笑/.test(text)) {
      return /宿根|草本|地被|麦冬|沿阶|吉祥/.test(text + cat) ? "常绿宿根" : "常绿";
    }
    if (cat === "宿根草本" || cat === "观赏草") return "落叶(宿根)";
    return "落叶";
  }

  function parseSpecBlob(text) {
    // 支持：1加仑=28;3加仑=45 或 1加仑:28，3加仑:45
    const out = [];
    String(text || "").split(/[;；,，|/]/).forEach((part) => {
      const m = String(part).trim().match(/^(.+?)\s*[=:：]\s*([\d.]+)\s*$/);
      if (m) out.push({ size: m[1].trim(), price: Number(m[2]) });
      else if (String(part).trim()) out.push({ size: String(part).trim(), price: null });
    });
    return out;
  }

  function defaultSpecPack(cat) {
    const pack = DEFAULT_SPEC_PACKS[cat] || DEFAULT_SPEC_PACKS["宿根草本"];
    const kind = specKindForCat(cat);
    return normalizeSpecs(pack.map((s) => ({ ...s, kind })));
  }

  /**
   * 为植物套用默认规格档
   * mode: emptyOnly | merge | replace
   * opts.plants: [{name, cat, specs}] 推荐传入合并后的植物列表
   */
  function applyDefaultSpecs(data, opts = {}) {
    const mode = opts.mode || "emptyOnly";
    const cats = opts.cats || Object.keys(DEFAULT_SPEC_PACKS);
    const targets = (opts.plants && opts.plants.length)
      ? opts.plants
      : Object.keys(data.customs || {}).map((name) => ({
        name,
        cat: data.customs[name].cat || "宿根草本",
        specs: data.customs[name].specs || getOverlay(data, name).specs || []
      }));

    let changed = 0;
    targets.forEach((p) => {
      const name = p.name;
      if (!name) return;
      const cat = p.cat || "宿根草本";
      if (!cats.includes(cat)) return;
      const ov = getOverlay(data, name);
      const custom = data.customs[name];
      const current = normalizeSpecs(
        (ov.specs && ov.specs.length) ? ov.specs : (custom?.specs || p.specs || [])
      );
      const pack = defaultSpecPack(cat);
      let next = current;
      if (mode === "replace") next = pack;
      else if (mode === "emptyOnly") {
        if (current.length) return;
        next = pack;
      } else if (mode === "merge") {
        const have = new Set(current.map((s) => s.size));
        next = [...current, ...pack.filter((s) => !have.has(s.size))];
        if (next.length === current.length) return;
      } else return;

      if (custom) {
        custom.specs = next;
        custom.updatedAt = new Date().toISOString();
      }
      setOverlay(data, name, { specs: next });
      changed += 1;
    });
    return { data: save(data), changed };
  }

  /**
   * 批量导入规范化行
   * row: { name, latin, cat, habit, h, flower, color, use, note, traits[], specs[], frequent }
   */
  function importTableRows(data, rows, opts = {}) {
    const mode = opts.mode || "merge"; // merge | skipExisting
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const report = [];

    (rows || []).forEach((raw) => {
      const name = String(raw.name || "").trim();
      if (!name) {
        skipped += 1;
        return;
      }
      const existsCustom = !!data.customs[name];
      const existsOverlay = !!data.overlays[name];
      const exists = existsCustom || existsOverlay || (opts.baseNames || []).includes(name);

      if (mode === "skipExisting" && exists) {
        skipped += 1;
        report.push({ name, action: "跳过(已存在)" });
        return;
      }

      const cat = inferCategory(raw);
      const habit = inferHabit(raw, cat);
      const specsFromRow = normalizeSpecs(raw.specs || []);
      const traits = normalizeTraits(raw.traits || []);

      if (!exists || existsCustom || opts.forceCustom) {
        const prev = data.customs[name] || {};
        const plant = {
          id: prev.id,
          name,
          cultivar: raw.cultivar || prev.cultivar || "",
          latin: raw.latin || prev.latin || "",
          cat,
          habit,
          life: raw.life || prev.life || cat,
          h: raw.h || prev.h || "",
          flower: raw.flower || prev.flower || "",
          color: raw.color || prev.color || "",
          use: raw.use || prev.use || "",
          note: raw.note || prev.note || "",
          traits: traits.length ? traits : normalizeTraits(prev.traits),
          traitNote: raw.traitNote || prev.traitNote || "",
          specs: specsFromRow.length
            ? (mode === "merge" && prev.specs ? mergeSpecs(prev.specs, specsFromRow) : specsFromRow)
            : (prev.specs || []),
          frequent: raw.frequent != null ? !!raw.frequent : true,
          favorite: !!raw.favorite,
          generalNote: raw.generalNote || ""
        };
        // auto default specs if still empty and option on
        if ((!plant.specs || !plant.specs.length) && opts.applyDefaultSpecs) {
          plant.specs = defaultSpecPack(cat);
        }
        upsertCustom(data, plant);
        if (existsCustom || exists) updated += 1;
        else created += 1;
        report.push({ name, cat, action: exists ? "更新" : "新增", specs: (plant.specs || []).length });
      } else {
        // base plant: only overlay specs/traits/notes
        const ov = getOverlay(data, name);
        const patch = {
          frequent: raw.frequent != null ? !!raw.frequent : ov.frequent,
          traits: traits.length ? traits : ov.traits,
          traitNote: raw.traitNote || ov.traitNote || "",
          generalNote: raw.generalNote || ov.generalNote || ""
        };
        if (specsFromRow.length) {
          patch.specs = mode === "merge" ? mergeSpecs(ov.specs, specsFromRow) : specsFromRow;
        } else if (opts.applyDefaultSpecs && !(ov.specs || []).length) {
          patch.specs = defaultSpecPack(cat);
        }
        setOverlay(data, name, patch);
        updated += 1;
        report.push({ name, cat, action: "更新基础种备注/报价", specs: (patch.specs || ov.specs || []).length });
      }
    });

    return {
      data: save(data),
      created,
      updated,
      skipped,
      report
    };
  }

  function mergeSpecs(a, b) {
    const map = new Map();
    normalizeSpecs(a).forEach((s) => map.set(s.size, s));
    normalizeSpecs(b).forEach((s) => {
      const cur = map.get(s.size);
      if (!cur) map.set(s.size, s);
      else map.set(s.size, {
        ...cur,
        price: s.price != null ? s.price : cur.price,
        note: s.note || cur.note,
        kind: s.kind || cur.kind
      });
    });
    return [...map.values()];
  }

  function normalizeSpecs(list) {
    return (list || [])
      .map((row) => {
        const size = String(row.size || "").trim();
        const price = row.price === "" || row.price == null ? null : Number(row.price);
        if (!size && (price == null || Number.isNaN(price))) return null;
        return {
          id: row.id || uid(),
          kind: row.kind === "height" ? "height" : "pot",
          size,
          price: price == null || Number.isNaN(price) ? null : price,
          unit: row.unit || "元/株",
          note: String(row.note || "").trim()
        };
      })
      .filter(Boolean);
  }

  function priceRangeText(specs) {
    const prices = normalizeSpecs(specs)
      .map((s) => s.price)
      .filter((n) => n != null && !Number.isNaN(n));
    if (!prices.length) return "";
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max ? `¥${min}` : `¥${min}–${max}`;
  }

  function specsSummary(specs, limit = 3) {
    const rows = normalizeSpecs(specs);
    if (!rows.length) return "";
    const bits = rows.slice(0, limit).map((s) => {
      const price = s.price != null ? `¥${s.price}` : "待询";
      return `${s.size} ${price}`;
    });
    if (rows.length > limit) bits.push(`等${rows.length}档`);
    return bits.join(" · ");
  }

  function normalizeImageUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^https?:\/\//i.test(s)) return s;
    if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(s)) return s;
    return "";
  }

  function estimateVaultBytes(data) {
    try {
      return JSON.stringify(data || {}).length;
    } catch {
      return 0;
    }
  }

  function blank() {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      customs: {},
      overlays: {}
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      const data = JSON.parse(raw);
      return {
        version: 1,
        updatedAt: data.updatedAt || new Date().toISOString(),
        customs: data.customs || {},
        overlays: data.overlays || {}
      };
    } catch {
      return blank();
    }
  }

  function save(data) {
    data.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      throw new Error("植物库保存失败（浏览器存储空间不足，请改用外链或清除部分图片）");
    }
    return data;
  }

  function normalizeTraits(list) {
    const ids = new Set(TRAITS.map((t) => t.id));
    return [...new Set((list || []).filter((id) => ids.has(id)))];
  }

  function traitLabels(list) {
    return normalizeTraits(list).map((id) => TRAIT_MAP[id] || id);
  }

  /** 根据名称/用途/备注推断建议标签（未手工保存前作软提示） */
  function inferTraits(p) {
    const text = `${p.name || ""} ${p.latin || ""} ${p.use || ""} ${p.note || ""} ${p.generalNote || ""}`;
    const out = [];
    if (/芳香|香味|香气|香樟|桂花|月季|迷迭香|薰衣草|薄荷|茉莉|瑞香|木樨|丁香|柚|柠檬|鼠尾草|百里香|香蜂|金合欢/.test(text)) {
      out.push("aromatic");
    }
    if (/生物|蜂|蝶|鸟|传粉|蜜源|昆虫|招引|生态/.test(text)) out.push("wildlife");
    if (/蜜源|蜜腺|招蜂/.test(text)) out.push("nectar");
    if (/可食|食用|果|蔬|茶|野菜|浆果|坚果|香草厨/.test(text)) out.push("edible");
    if (/药用|药草|入药|本草|中药/.test(text)) out.push("medicinal");
    if (/原生|乡土|华东|江南|上海野生|地带性/.test(text)) out.push("native");
    if (/疗愈|治愈|感官|芳香疗/.test(text)) out.push("healing");
    if (/雨水|耐湿|水湿|雨洪|湿地/.test(text)) out.push("rain");
    if (/屋顶|轻型基质|浅土/.test(text)) out.push("roof");
    const natives = /香樟|女贞|朴树|榉树|乌桕|枫杨|三角枫|鸡爪槭|石楠|海桐|八角金盘|麦冬|沿阶草|吉祥草|络石|薜荔|萱草|玉簪|葱兰|石蒜|芦苇|蒲苇/;
    if (natives.test(p.name || "")) out.push("native");
    return normalizeTraits(out);
  }

  function getOverlay(data, name) {
    return data.overlays[name] || {
      favorite: false,
      frequent: false,
      tags: [],
      traits: [],
      traitNote: "",
      generalNote: "",
      imageUrl: "",
      specs: [],
      projectLogs: []
    };
  }

  function setOverlay(data, name, patch) {
    const cur = getOverlay(data, name);
    const next = { ...cur, ...patch };
    if (patch.traits !== undefined) next.traits = normalizeTraits(patch.traits);
    if (patch.specs !== undefined) next.specs = normalizeSpecs(patch.specs);
    if (patch.imageUrl !== undefined) next.imageUrl = normalizeImageUrl(patch.imageUrl);
    if (!next.projectLogs) next.projectLogs = cur.projectLogs || [];
    data.overlays[name] = next;
    return save(data);
  }

  function upsertCustom(data, plant) {
    const name = String(plant.name || "").trim();
    if (!name) throw new Error("植物中文名不能为空");
    const specs = normalizeSpecs(plant.specs);
    const record = {
      id: plant.id || (data.customs[name] && data.customs[name].id) || uid(),
      cat: plant.cat || "宿根草本",
      name,
      latin: plant.latin || "",
      life: plant.life || "",
      habit: plant.habit || "落叶",
      h: plant.h || "",
      flower: plant.flower || "",
      color: plant.color || "",
      use: plant.use || "",
      note: plant.note || "",
      traits: normalizeTraits(plant.traits),
      traitNote: plant.traitNote || "",
      specs,
      spread: plant.spread !== undefined && plant.spread !== "" ? Number(plant.spread) : undefined,
      density: plant.density !== undefined && plant.density !== "" ? Number(plant.density) : undefined,
      source: "custom",
      cultivar: plant.cultivar || "",
      createdAt: (data.customs[name] && data.customs[name].createdAt) || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const imageUrl = normalizeImageUrl(plant.imageUrl);
    if (imageUrl) record.imageUrl = imageUrl;
    if (record.spread == null || Number.isNaN(record.spread)) delete record.spread;
    if (record.density == null || Number.isNaN(record.density)) delete record.density;
    data.customs[name] = record;
    const overlayPatch = {
      favorite: !!plant.favorite,
      frequent: plant.frequent !== undefined ? !!plant.frequent : getOverlay(data, name).frequent,
      generalNote: plant.generalNote != null ? plant.generalNote : getOverlay(data, name).generalNote,
      traits: record.traits,
      traitNote: record.traitNote,
      specs: record.specs,
      projectLogs: plant.projectLogs || getOverlay(data, name).projectLogs
    };
    if (plant.imageUrl !== undefined) overlayPatch.imageUrl = imageUrl;
    setOverlay(data, name, overlayPatch);
    return data;
  }

  function removeCustom(data, name) {
    delete data.customs[name];
    delete data.overlays[name];
    return save(data);
  }

  function addProjectLog(data, name, log) {
    const ov = getOverlay(data, name);
    const entry = {
      id: uid(),
      project: log.project || "未命名项目",
      year: log.year || String(new Date().getFullYear()),
      place: log.place || "",
      performance: log.performance || "",
      rating: Number(log.rating || 3),
      season: log.season || "",
      createdAt: new Date().toISOString()
    };
    ov.projectLogs = [entry, ...(ov.projectLogs || [])];
    data.overlays[name] = ov;
    return save(data);
  }

  function removeProjectLog(data, name, logId) {
    const ov = getOverlay(data, name);
    ov.projectLogs = (ov.projectLogs || []).filter((x) => x.id !== logId);
    data.overlays[name] = ov;
    return save(data);
  }

  function merge(basePlants, data) {
    const map = new Map();
    (basePlants || []).forEach((p) => {
      map.set(p.name, {
        ...p,
        source: "base",
        favorite: false,
        frequent: false,
        generalNote: "",
        projectLogs: [],
        cultivar: "",
        traits: [],
        traitNote: "",
        traitsInferred: false,
        specs: []
      });
    });
    Object.values(data.customs || {}).forEach((p) => {
      map.set(p.name, {
        ...p,
        source: "custom",
        favorite: false,
        frequent: false,
        generalNote: "",
        projectLogs: [],
        traits: normalizeTraits(p.traits),
        traitNote: p.traitNote || "",
        traitsInferred: false,
        specs: normalizeSpecs(p.specs)
      });
    });
    map.forEach((p, name) => {
      const ov = data.overlays[name];
      let traitsLocked = false;
      if (ov) {
        p.favorite = !!ov.favorite;
        p.frequent = !!ov.frequent;
        p.generalNote = ov.generalNote || "";
        p.projectLogs = ov.projectLogs || [];
        p.tags = ov.tags || [];
        if (ov.spread != null && ov.spread !== "") p.spread = Number(ov.spread);
        if (ov.density != null && ov.density !== "") p.density = Number(ov.density);
        if (Array.isArray(ov.traits)) {
          p.traits = normalizeTraits(ov.traits);
          p.traitsInferred = false;
          traitsLocked = true;
        }
        if (ov.traitNote != null) p.traitNote = ov.traitNote;
        if (Array.isArray(ov.specs)) p.specs = normalizeSpecs(ov.specs);
        if (p.generalNote) {
          p.note = [p.note, `【库备注】${p.generalNote}`].filter(Boolean).join("；");
        }
      }
      if (ov && ov.imageUrl) {
        p.imageUrl = normalizeImageUrl(ov.imageUrl);
      } else if (p.source === "custom" && data.customs[name]?.imageUrl) {
        p.imageUrl = normalizeImageUrl(data.customs[name].imageUrl);
      }
      if (p.source === "custom" && Array.isArray(data.customs[name]?.traits) && !traitsLocked) {
        p.traits = normalizeTraits(data.customs[name].traits);
        p.traitsInferred = false;
        traitsLocked = true;
      }
      if (p.source === "custom" && Array.isArray(data.customs[name]?.specs) && !(ov && Array.isArray(ov.specs))) {
        p.specs = normalizeSpecs(data.customs[name].specs);
      }
      if (!traitsLocked && (!p.traits || !p.traits.length)) {
        const inferred = inferTraits(p);
        if (inferred.length) {
          p.traits = inferred;
          p.traitsInferred = true;
        }
      }
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "zh"));
  }

  function exportVault(data) {
    return {
      type: "woo-plant-vault",
      version: 1,
      exportedAt: new Date().toISOString(),
      customs: data.customs,
      overlays: data.overlays
    };
  }

  function importVault(data, incoming, mode = "merge") {
    const pack = typeof incoming === "string" ? JSON.parse(incoming) : incoming;
    if (!pack || (!pack.customs && !pack.overlays)) throw new Error("无法识别的植物库文件");
    if (mode === "replace") {
      data.customs = pack.customs || {};
      data.overlays = pack.overlays || {};
    } else {
      data.customs = { ...data.customs, ...(pack.customs || {}) };
      Object.entries(pack.overlays || {}).forEach(([name, ov]) => {
        const cur = getOverlay(data, name);
        data.overlays[name] = {
          ...cur,
          ...ov,
          traits: normalizeTraits(ov.traits != null ? ov.traits : cur.traits),
          traitNote: ov.traitNote != null ? ov.traitNote : cur.traitNote,
          specs: normalizeSpecs(ov.specs != null ? ov.specs : cur.specs),
          projectLogs: [...(ov.projectLogs || []), ...(cur.projectLogs || [])]
            .filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i)
        };
      });
    }
    return save(data);
  }

  function stats(data, merged) {
    const traitCounts = {};
    TRAITS.forEach((t) => { traitCounts[t.id] = 0; });
    (merged || []).forEach((p) => {
      (p.traits || []).forEach((id) => {
        if (traitCounts[id] != null) traitCounts[id] += 1;
      });
    });
    return {
      total: merged.length,
      custom: Object.keys(data.customs || {}).length,
      favorite: merged.filter((p) => p.favorite).length,
      frequent: merged.filter((p) => p.frequent).length,
      withLogs: merged.filter((p) => (p.projectLogs || []).length).length,
      withTraits: merged.filter((p) => (p.traits || []).length && !p.traitsInferred).length,
      withSpecs: merged.filter((p) => (p.specs || []).length).length,
      traitCounts
    };
  }

  return {
    KEY, TRAITS, TRAIT_MAP, POT_PRESETS, HEIGHT_PRESETS_SHRUB, HEIGHT_PRESETS_TREE,
    DEFAULT_SPEC_PACKS, CAT_ALIASES,
    load, save, blank, merge, upsertCustom, removeCustom,
    getOverlay, setOverlay, addProjectLog, removeProjectLog,
    exportVault, importVault, stats, uid, normalizeTraits, traitLabels, inferTraits,
    specKindForCat, specLabelForKind, specPresetsForCat, normalizeSpecs, priceRangeText, specsSummary,
    normalizeCat, inferCategory, inferHabit, parseSpecBlob, defaultSpecPack,
    applyDefaultSpecs, importTableRows, mergeSpecs,
    normalizeImageUrl, estimateVaultBytes
  };
})();
