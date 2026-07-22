/**
 * Naturalistic planting AI engine
 * + evergreen/deciduous ratio
 * + flower-color ratio controls
 */
const GardenAI = (() => {
  const LAYERS = [
    { id: "canopy", title: "① 骨架乔木 / 庭荫", hint: "常绿+落叶结构，控制数量", cats: ["乔木"], defaultQty: 1 },
    { id: "shrub", title: "② 花灌 / 中层", hint: "季相花灌与常绿背景", cats: ["灌木"], defaultQty: 3 },
    { id: "matrix", title: "③ 宿根基质 Matrix", hint: "自然主义主体，重复种植", cats: ["宿根草本"], defaultQty: 8 },
    { id: "grass", title: "④ 观赏草织理", hint: "秋冬结构与动态", cats: ["观赏草"], defaultQty: 5 },
    { id: "ground", title: "⑤ 地被 / 藤 / 水湿", hint: "缝合地表，水缘可选", cats: ["地被", "藤本", "水湿生"], defaultQty: 6 }
  ];

  const COLOR_KEYS = ["white", "pink", "yellow", "purple", "foliage"];
  const COLOR_LABELS = {
    white: "白",
    pink: "粉红",
    yellow: "黄橙",
    purple: "紫蓝",
    foliage: "绿叶"
  };
  const COLOR_CLASS = {
    white: "c-white",
    pink: "c-pink",
    yellow: "c-yellow",
    purple: "c-purple",
    foliage: "c-foliage"
  };

  function seasonOf(flower = "") {
    const f = String(flower);
    const flags = { spring: 0, summer: 0, autumn: 0, winter: 0 };
    if (/12|1-3|1月|2月|冬|茶梅|腊梅|梅/.test(f) || /10-次年|10-12/.test(f)) flags.winter = 1;
    if (/2-3|3月|3-4|3-5|4月|4-5|4-6|春/.test(f)) flags.spring = 1;
    if (/5-7|5-8|5-9|5-10|5-11|6-|7-|夏/.test(f)) flags.summer = 1;
    if (/8-|9-|10-|秋|花序/.test(f)) flags.autumn = 1;
    if (!flags.spring && !flags.summer && !flags.autumn && !flags.winter) {
      if (/不显|叶/.test(f)) flags.spring = 0.3;
    }
    return flags;
  }

  function isEvergreen(habit = "") {
    return /常绿/.test(String(habit));
  }

  function isDeciduous(habit = "") {
    const h = String(habit);
    if (/半常绿/.test(h)) return false;
    return /落叶/.test(h) || !isEvergreen(h);
  }

  function colorFamily(color = "", name = "") {
    const c = `${color} ${name}`;
    if (/不显|叶色|银灰叶|蓝灰叶|白绿叶|银边|绿叶|花序|银褐|粉雾/.test(c) && !/白|粉|红|黄|紫|蓝|橙/.test(color.replace(/不显|叶色|银灰叶|蓝灰叶|白绿叶|银边叶|银褐花序|粉雾/g, ""))) {
      // grasses / foliage first
      if (/芒|狼尾|针茅|羊茅|粉黛|银叶|矾根|常春|麦冬|沿阶|吉祥|女贞|石楠|海桐|香樟|朴|榉|银杏|无患|乌桕|槭|枫/.test(name) || /不显|叶|花序|银灰|蓝灰|白绿|银边|银褐|粉雾/.test(color)) {
        if (/粉雾|粉/.test(color) && /乱子草|粉黛/.test(name)) return "pink";
        return "foliage";
      }
    }
    if (/不显/.test(color) && !/白|粉|红|黄|紫|蓝|橙|玫/.test(color)) return "foliage";
    if (/白|乳白|银白|淡粉白/.test(c) && !/紫|蓝|红|黄|橙/.test(color)) return "white";
    if (/粉白|白\/粉|粉\/白/.test(c)) return "white";
    if (/粉|红|玫|橙红|紫红/.test(c) && !/^黄|金|橙[^红]/.test(color)) {
      if (/紫红|玫红/.test(c)) return /紫/.test(color) && !/红|粉|玫/.test(color.replace("紫红", "")) ? "purple" : "pink";
      return "pink";
    }
    if (/黄|橙|金/.test(c)) return "yellow";
    if (/紫|蓝|青/.test(c)) return "purple";
    if (/白/.test(c)) return "white";
    return "foliage";
  }

  function normalizeColors(map) {
    const out = {};
    let sum = 0;
    COLOR_KEYS.forEach((k) => {
      out[k] = Math.max(0, Number(map[k] || 0));
      sum += out[k];
    });
    if (sum <= 0) {
      COLOR_KEYS.forEach((k) => { out[k] = 20; });
      sum = 100;
    }
    COLOR_KEYS.forEach((k) => { out[k] = Math.round((out[k] / sum) * 100); });
    // fix rounding drift
    const drift = 100 - COLOR_KEYS.reduce((a, k) => a + out[k], 0);
    out.white = Math.max(0, out.white + drift);
    return out;
  }

  function scorePlant(p, ctx) {
    let s = 1;
    const note = `${p.note || ""} ${p.use || ""} ${p.name || ""}`;
    const sun = ctx.sun;
    const moisture = ctx.moisture;
    const style = ctx.style;

    if (sun === "shade") {
      if (/耐荫|林下|半荫/.test(note) || /玉簪|麦冬|杜鹃|山茶|吉祥|常春藤|络石/.test(p.name)) s += 3;
      if (/狼尾|松果菊|粉黛/.test(p.name) && p.cat === "宿根草本") s -= 2;
    }
    if (sun === "full") {
      if (/阳光|耐旱|花境|招蜂/.test(note) || /紫薇|松果菊|狼尾|芒|金鸡菊|景天/.test(p.name)) s += 2;
    }
    if (sun === "partial" && /半荫|林缘|花境|庭院/.test(note)) s += 1.5;

    if (moisture === "wet") {
      if (/耐湿|水|雨水|湿生|水缘/.test(note) || p.cat === "水湿生" || /黄花鸢尾|千屈菜|再力|梭鱼|木芙蓉|乌桕/.test(p.name)) s += 3;
      if (/忌积水|排水要好|排水良好/.test(note)) s -= 2;
    }
    if (moisture === "dry") {
      if (/耐旱|排水/.test(note) || /景天|狼尾|迷迭香|金鸡菊/.test(p.name)) s += 2;
      if (p.cat === "水湿生") s -= 3;
    }

    if (style === "healing" && /芳香|疗愈|触|栀子|迷迭香|桂花|腊梅|绣球|荚蒾|薄荷/.test(note + p.name)) s += 3;
    if (style === "meadow" && (p.cat === "宿根草本" || p.cat === "观赏草")) s += 2;
    if (style === "woodland" && /林下|林缘|耐荫|杜鹃|玉簪|麦冬|鸡爪槭|红枫|结香/.test(note + p.name)) s += 2.5;
    if (style === "season" && p.flower && !/不显/.test(p.color || "")) s += 1.5;

    if (/香樟|桂花|无患子|鸡爪槭|紫薇|海桐|红花檵木/.test(p.name)) s += 0.4;
    // studio vault signals
    if (p.frequent) s += 1.8;
    if (p.favorite) s += 1.2;
    if ((p.projectLogs || []).length) {
      const avg = p.projectLogs.reduce((a, x) => a + Number(x.rating || 3), 0) / p.projectLogs.length;
      s += (avg - 3) * 0.8;
    }
    // 专题特色偏好
    const prefer = ctx.preferredTraits || [];
    if (prefer.length && Array.isArray(p.traits)) {
      const hit = prefer.filter((t) => p.traits.includes(t)).length;
      if (hit) s += hit * 2.2;
      else s -= 0.35;
    }
    if ((p.specs || []).length) s += 0.15;
    return s;
  }

  function parsePrompt(text = "") {
    const t = text.trim();
    const ctx = {};
    if (/全日照|开敞|无荫|向阳/.test(t)) ctx.sun = "full";
    if (/半荫|疏林|林缘/.test(t)) ctx.sun = "partial";
    if (/林下|荫|背阴|蔽荫/.test(t)) ctx.sun = "shade";
    if (/雨水|湿地|水边|滨河|积水|低洼/.test(t)) ctx.moisture = "wet";
    if (/干旱|排水好|砂|坡地|屋顶/.test(t)) ctx.moisture = "dry";
    if (/疗愈|芳香|五感|康养/.test(t)) ctx.style = "healing";
    if (/草甸|matrix|花境|自然主义|野趣/.test(t)) ctx.style = "meadow";
    if (/林缘|林地|林下花园/.test(t)) ctx.style = "woodland";
    if (/四季|季相|花期/.test(t)) ctx.style = "season";
    if (/口袋公园|滨河|社区/.test(t)) ctx.scale = "M";
    if (/小庭院|阳台|窄/.test(t)) ctx.scale = "S";
    if (/大面积|公园|公顷/.test(t)) ctx.scale = "L";
    if (/常绿为主|多常绿/.test(t)) ctx.evergreenRatio = 65;
    if (/落叶为主|多落叶|季相树/.test(t)) ctx.evergreenRatio = 25;

    const wants = [];
    const map = [
      [/海棠/, "垂丝海棠"], [/樱/, "染井吉野樱"], [/绣球|八仙花/, "八仙花/绣球"],
      [/紫薇/, "紫薇"], [/桂花/, "桂花"], [/玉簪/, "玉簪"], [/狼尾/, "狼尾草"],
      [/芒/, "细叶芒"], [/粉黛/, "粉黛乱子草"], [/栀子/, "栀子花"], [/迷迭香/, "迷迭香"],
      [/麦冬/, "麦冬"], [/萱草/, "萱草"], [/松果菊/, "松果菊"], [/茶梅/, "茶梅"],
      [/腊梅/, "腊梅"], [/鸢尾/, "鸢尾(德国鸢尾)"]
    ];
    map.forEach(([re, name]) => { if (re.test(t)) wants.push(name); });
    ctx.wants = wants;
    ctx.raw = t;
    return ctx;
  }

  function qtyFor(layerId, scale) {
    const base = {
      canopy: { S: 1, M: 2, L: 3 },
      shrub: { S: 2, M: 4, L: 6 },
      matrix: { S: 5, M: 9, L: 15 },
      grass: { S: 3, M: 6, L: 10 },
      ground: { S: 4, M: 8, L: 12 }
    }[layerId][scale] || 3;
    if (layerId === "matrix" || layerId === "grass" || layerId === "ground") return base;
    if (layerId === "canopy") return Math.min(base, 3);
    return Math.max(2, Math.round(base * 0.7));
  }

  function plantEntry(p, qty) {
    const q = Number(qty) || 1;
    const spread = p.spread != null && p.spread !== "" ? Number(p.spread) : estimateSpread(p);
    const row = { ...p, qty: q, mix: q, spread };
    if (p.density != null && p.density !== "") row.density = Number(p.density);
    return row;
  }

  function weightedQty(items) {
    return items.reduce((s, p) => s + Number(p.qty || 1), 0);
  }

  function pickByConstraints(pool, n, ctx, used, habitNeed, colorNeed) {
    const picked = [];
    const localUsed = new Set(used);

    for (let i = 0; i < n; i++) {
      const egNeed = habitNeed.evergreen;
      const deNeed = habitNeed.deciduous;
      const preferEg = egNeed > deNeed;

      // color: pick the family with highest remaining need among available
      let bestColor = null;
      let bestColorNeed = -1;
      COLOR_KEYS.forEach((k) => {
        if ((colorNeed[k] || 0) > bestColorNeed) {
          bestColorNeed = colorNeed[k];
          bestColor = k;
        }
      });

      const candidates = pool
        .filter((p) => !localUsed.has(p.name))
        .map((p) => {
          const eg = isEvergreen(p.habit);
          const fam = colorFamily(p.color, p.name);
          let s = scorePlant(p, ctx) + Math.random() * 0.4;
          if (preferEg && eg) s += 2.2;
          if (!preferEg && !eg) s += 2.2;
          if (egNeed <= 0 && eg) s -= 2.5;
          if (deNeed <= 0 && !eg) s -= 2.5;
          if (fam === bestColor) s += 2.4;
          if ((colorNeed[fam] || 0) <= 0) s -= 1.2;
          return { p, s, eg, fam };
        })
        .sort((a, b) => b.s - a.s);

      if (!candidates.length) break;
      const hit = candidates[0];
      picked.push(hit.p);
      localUsed.add(hit.p.name);
      if (hit.eg) habitNeed.evergreen = Math.max(0, habitNeed.evergreen - 1);
      else habitNeed.deciduous = Math.max(0, habitNeed.deciduous - 1);
      colorNeed[hit.fam] = Math.max(0, (colorNeed[hit.fam] || 0) - 1);
    }
    return picked;
  }

  function layerNeeds(scale, style) {
    const need = {
      canopy: scale === "S" ? 2 : scale === "M" ? 3 : 4,
      shrub: scale === "S" ? 3 : 5,
      matrix: scale === "S" ? 4 : scale === "M" ? 6 : 8,
      grass: scale === "S" ? 2 : 3,
      ground: scale === "S" ? 2 : 3
    };
    if (style === "meadow") need.matrix += 1;
    if (style === "woodland") need.canopy = Math.max(need.canopy, 3);
    return need;
  }

  function allocateHabitSlots(total, evergreenRatio) {
    const eg = Math.round(total * (evergreenRatio / 100));
    return { evergreen: eg, deciduous: Math.max(0, total - eg) };
  }

  function allocateColorSlots(total, colorRatio) {
    const norm = normalizeColors(colorRatio);
    const slots = {};
    let assigned = 0;
    COLOR_KEYS.forEach((k, idx) => {
      if (idx === COLOR_KEYS.length - 1) {
        slots[k] = Math.max(0, total - assigned);
      } else {
        slots[k] = Math.round((norm[k] / 100) * total);
        assigned += slots[k];
      }
    });
    return slots;
  }

  function generate(plants, options) {
    const promptCtx = parsePrompt(options.prompt || "");
    const evergreenRatio = Number(
      promptCtx.evergreenRatio != null ? promptCtx.evergreenRatio : (options.evergreenRatio ?? 40)
    );
    const colorRatio = normalizeColors(options.colorRatio || {
      white: 25, pink: 25, yellow: 15, purple: 20, foliage: 15
    });

    const ctx = {
      sun: promptCtx.sun || options.sun || "partial",
      moisture: promptCtx.moisture || options.moisture || "mesic",
      style: promptCtx.style || options.style || "meadow",
      scale: promptCtx.scale || options.scale || "M",
      evergreenRatio,
      colorRatio,
      preferredTraits: options.preferredTraits || []
    };

    const used = new Set();
    const scheme = { layers: Object.fromEntries(LAYERS.map((l) => [l.id, []])), ctx, log: [] };
    const needs = layerNeeds(ctx.scale, ctx.style);
    const totalSlots = Object.values(needs).reduce((a, b) => a + b, 0);
    const habitNeed = allocateHabitSlots(totalSlots, evergreenRatio);
    const colorNeed = allocateColorSlots(totalSlots, colorRatio);

    scheme.log.push(`目标常绿 ${evergreenRatio}% / 落叶 ${100 - evergreenRatio}%`);
    scheme.log.push(`目标花色：${COLOR_KEYS.map((k) => `${COLOR_LABELS[k]}${colorRatio[k]}%`).join(" · ")}`);
    if ((options.preferredTraitLabels || []).length) {
      scheme.log.push(`专题偏好：${options.preferredTraitLabels.join("、")}`);
    } else if (ctx.preferredTraits.length) {
      scheme.log.push(`专题偏好：${ctx.preferredTraits.join("、")}`);
    }

    (promptCtx.wants || []).forEach((name) => {
      const p = plants.find((x) => x.name === name);
      if (!p || used.has(p.name)) return;
      const layer = LAYERS.find((l) => l.cats.includes(p.cat)) || LAYERS[2];
      scheme.layers[layer.id].push(plantEntry(p, qtyFor(layer.id, ctx.scale)));
      used.add(p.name);
      if (isEvergreen(p.habit)) habitNeed.evergreen = Math.max(0, habitNeed.evergreen - 1);
      else habitNeed.deciduous = Math.max(0, habitNeed.deciduous - 1);
      const fam = colorFamily(p.color, p.name);
      colorNeed[fam] = Math.max(0, (colorNeed[fam] || 0) - 1);
      scheme.log.push(`按描述优先纳入：${p.name}`);
    });

    LAYERS.forEach((layer) => {
      const pool = plants.filter((p) => layer.cats.includes(p.cat));
      // For ground on non-wet sites, de-prioritize aquatic by pool order via score already
      let poolUse = pool;
      if (layer.id === "ground" && ctx.moisture !== "wet") {
        poolUse = pool.filter((p) => p.cat !== "水湿生").concat(pool.filter((p) => p.cat === "水湿生"));
      }
      const existing = scheme.layers[layer.id].length;
      const n = Math.max(0, needs[layer.id] - existing);
      const picks = pickByConstraints(poolUse, n, ctx, used, habitNeed, colorNeed);
      picks.forEach((p) => {
        used.add(p.name);
        scheme.layers[layer.id].push(plantEntry(p, qtyFor(layer.id, ctx.scale)));
      });
    });

    if (ctx.moisture === "wet") {
      const wetPool = plants.filter((p) => p.cat === "水湿生" && !used.has(p.name));
      const wet = pickByConstraints(wetPool, 2, ctx, used, habitNeed, colorNeed);
      wet.forEach((p) => {
        used.add(p.name);
        scheme.layers.ground.push(plantEntry(p, qtyFor("ground", ctx.scale)));
      });
      if (wet.length) scheme.log.push(`湿生补充：${wet.map((p) => p.name).join("、")}`);
    }

    // Final ratio polish: if evergreen far from target, swap within woody layers
    polishHabitRatio(scheme, plants, evergreenRatio);
    polishColorRatio(scheme, plants, colorRatio);

    scheme.narrative = buildNarrative(scheme);
    scheme.log.push(`条件：日照=${labelSun(ctx.sun)}，水分=${labelMoisture(ctx.moisture)}，风格=${labelStyle(ctx.style)}，尺度=${ctx.scale}`);
    return scheme;
  }

  function allPlants(scheme) {
    return Object.values(scheme.layers || {}).flat();
  }

  function polishHabitRatio(scheme, plants, targetEg) {
    const items = allPlants(scheme);
    if (!items.length) return;
    const qty = weightedQty(items);
    let egQty = items.reduce((s, p) => s + (isEvergreen(p.habit) ? Number(p.qty || 1) : 0), 0);
    let pct = Math.round((egQty / qty) * 100);
    const used = new Set(items.map((p) => p.name));
    let guard = 0;
    while (Math.abs(pct - targetEg) > 8 && guard < 6) {
      guard += 1;
      const wantMoreEg = pct < targetEg;
      // find a plant of opposite habit in canopy/shrub/matrix to replace
      const layersOrder = ["canopy", "shrub", "ground", "matrix", "grass"];
      let swapped = false;
      for (const lid of layersOrder) {
        const list = scheme.layers[lid] || [];
        const idx = list.findIndex((p) => (wantMoreEg ? !isEvergreen(p.habit) : isEvergreen(p.habit)));
        if (idx < 0) continue;
        const old = list[idx];
        const layer = LAYERS.find((l) => l.id === lid);
        const cand = plants
          .filter((p) => layer.cats.includes(p.cat) && !used.has(p.name))
          .filter((p) => (wantMoreEg ? isEvergreen(p.habit) : !isEvergreen(p.habit)))
          .sort((a, b) => scorePlant(b, scheme.ctx) - scorePlant(a, scheme.ctx))[0];
        if (!cand) continue;
        used.delete(old.name);
        used.add(cand.name);
        list[idx] = {
          ...cand,
          qty: old.qty,
          mix: old.mix ?? old.qty,
          spread: old.spread ?? estimateSpread(cand),
          density: old.densityLocked ? old.density : cand.density,
          densityLocked: old.densityLocked,
          area: old.area,
          areaLocked: old.areaLocked,
          spreadLocked: old.spreadLocked
        };
        swapped = true;
        break;
      }
      if (!swapped) break;
      const now = allPlants(scheme);
      egQty = now.reduce((s, p) => s + (isEvergreen(p.habit) ? Number(p.qty || 1) : 0), 0);
      pct = Math.round((egQty / weightedQty(now)) * 100);
    }
    scheme.log.push(`常绿比例校准后约 ${pct}%（目标 ${targetEg}%）`);
  }

  function polishColorRatio(scheme, plants, targetColors) {
    const norm = normalizeColors(targetColors);
    const items = allPlants(scheme);
    if (!items.length) return;
    const used = new Set(items.map((p) => p.name));
    const actual = colorShare(items);
    // For each under-represented color, try one swap in matrix/shrub
    COLOR_KEYS.forEach((fam) => {
      if ((actual[fam] || 0) + 6 >= norm[fam]) return;
      const layersOrder = ["matrix", "shrub", "grass", "ground", "canopy"];
      for (const lid of layersOrder) {
        const list = scheme.layers[lid] || [];
        // replace an over-represented family plant
        let overFam = COLOR_KEYS.slice().sort((a, b) => (actual[b] - norm[b]) - (actual[a] - norm[a]))[0];
        const idx = list.findIndex((p) => colorFamily(p.color, p.name) === overFam);
        if (idx < 0) continue;
        const layer = LAYERS.find((l) => l.id === lid);
        const cand = plants
          .filter((p) => layer.cats.includes(p.cat) && !used.has(p.name))
          .filter((p) => colorFamily(p.color, p.name) === fam)
          .sort((a, b) => scorePlant(b, scheme.ctx) - scorePlant(a, scheme.ctx))[0];
        if (!cand) continue;
        const old = list[idx];
        used.delete(old.name);
        used.add(cand.name);
        list[idx] = {
          ...cand,
          qty: old.qty,
          mix: old.mix ?? old.qty,
          spread: old.spread ?? estimateSpread(cand),
          density: old.densityLocked ? old.density : cand.density,
          densityLocked: old.densityLocked,
          area: old.area,
          areaLocked: old.areaLocked,
          spreadLocked: old.spreadLocked
        };
        Object.assign(actual, colorShare(allPlants(scheme)));
        break;
      }
    });
    const finalShare = colorShare(allPlants(scheme));
    scheme.log.push(`花色实际：${COLOR_KEYS.map((k) => `${COLOR_LABELS[k]}${finalShare[k] || 0}%`).join(" · ")}`);
  }

  function rebalance(scheme, plants, options) {
    const evergreenRatio = Number(options.evergreenRatio ?? 40);
    const colorRatio = normalizeColors(options.colorRatio || {});
    scheme.ctx = {
      ...(scheme.ctx || {}),
      sun: options.sun || scheme.ctx?.sun || "partial",
      moisture: options.moisture || scheme.ctx?.moisture || "mesic",
      style: options.style || scheme.ctx?.style || "meadow",
      scale: options.scale || scheme.ctx?.scale || "M",
      evergreenRatio,
      colorRatio
    };
    scheme.log = scheme.log || [];
    polishHabitRatio(scheme, plants, evergreenRatio);
    polishColorRatio(scheme, plants, colorRatio);
    scheme.narrative = buildNarrative(scheme);
    return scheme;
  }

  function colorShare(items) {
    const qty = weightedQty(items) || 1;
    const bag = { white: 0, pink: 0, yellow: 0, purple: 0, foliage: 0 };
    items.forEach((p) => {
      bag[colorFamily(p.color, p.name)] += Number(p.qty || 1);
    });
    const out = {};
    COLOR_KEYS.forEach((k) => { out[k] = Math.round((bag[k] / qty) * 100); });
    return out;
  }

  function habitShare(items) {
    const qty = weightedQty(items) || 1;
    const eg = items.reduce((s, p) => s + (isEvergreen(p.habit) ? Number(p.qty || 1) : 0), 0);
    const evergreen = Math.round((eg / qty) * 100);
    return { evergreen, deciduous: 100 - evergreen };
  }

  function balanceSeasons(scheme, plants) {
    const all = allPlants(scheme);
    const cov = { spring: 0, summer: 0, autumn: 0, winter: 0 };
    all.forEach((p) => {
      const s = seasonOf(p.flower);
      Object.keys(cov).forEach((k) => { cov[k] += s[k]; });
    });
    const used = new Set(all.map((p) => p.name));
    const additions = [];
    const fillers = {
      spring: ["垂丝海棠", "鸢尾(德国鸢尾)", "紫荆", "杜鹃(春鹃)"],
      summer: ["紫薇", "八仙花/绣球", "萱草", "松果菊", "栀子花"],
      autumn: ["桂花", "粉黛乱子草", "细叶芒", "木芙蓉", "景天(八宝)"],
      winter: ["茶梅", "腊梅", "梅花", "山茶"]
    };
    Object.entries(cov).forEach(([season, v]) => {
      if (v >= 2) return;
      for (const name of fillers[season]) {
        const p = plants.find((x) => x.name === name);
        if (!p || used.has(p.name)) continue;
        const layer = LAYERS.find((l) => l.cats.includes(p.cat)) || LAYERS[2];
        scheme.layers[layer.id] = scheme.layers[layer.id] || [];
        scheme.layers[layer.id].push(plantEntry(p, layer.id === "canopy" ? 1 : 4));
        used.add(p.name);
        additions.push(`${season}:${p.name}`);
        break;
      }
    });
    if (scheme.ctx?.evergreenRatio != null) {
      polishHabitRatio(scheme, plants, scheme.ctx.evergreenRatio);
    }
    if (scheme.ctx?.colorRatio) {
      polishColorRatio(scheme, plants, scheme.ctx.colorRatio);
    }
    scheme.narrative = buildNarrative(scheme);
    return { scheme, additions, coverage: cov };
  }

  function buildNarrative(scheme) {
    const ctx = scheme.ctx || {};
    const names = (id) => (scheme.layers[id] || []).map((p) => p.name).join("、") || "（待补充）";
    const items = allPlants(scheme);
    const habit = habitShare(items);
    const colors = colorShare(items);
    const colorText = COLOR_KEYS.map((k) => `${COLOR_LABELS[k]}${colors[k] || 0}%`).join("、");
    return [
      `本方案按自然主义分层矩阵配置，适配${labelSun(ctx.sun)}、${labelMoisture(ctx.moisture)}，风格偏向${labelStyle(ctx.style)}。`,
      `常绿/落叶目标 ${ctx.evergreenRatio ?? "-"}% / ${ctx.evergreenRatio != null ? 100 - ctx.evergreenRatio : "-"}%，实际约 ${habit.evergreen}% / ${habit.deciduous}%。`,
      `花色实际结构：${colorText}。`,
      `骨架层：${names("canopy")}；中层：${names("shrub")}。`,
      `基质层：${names("matrix")}；草层：${names("grass")}；地表：${names("ground")}。`,
      `建议同种成片重复种植，宿根与草类数量高于乔灌，以维持自然主义密度。`
    ].join("\n");
  }

  function labelSun(v) {
    return ({ full: "全日照", partial: "半荫疏林", shade: "林下荫地" })[v] || v;
  }
  function labelMoisture(v) {
    return ({ dry: "偏旱排水", mesic: "中生", wet: "偏湿/雨水" })[v] || v;
  }
  function labelStyle(v) {
    return ({ meadow: "草甸花境", woodland: "林缘自然", healing: "芳香疗愈", season: "四季观花" })[v] || v;
  }

  function analyze(scheme, targets = {}) {
    const all = allPlants(scheme);
    const seasons = { spring: 0, summer: 0, autumn: 0, winter: 0 };
    let perennial = 0;
    all.forEach((p) => {
      const s = seasonOf(p.flower);
      Object.keys(seasons).forEach((k) => { seasons[k] += s[k]; });
      if (/宿根|观赏草|地被/.test(p.life) || ["宿根草本", "观赏草", "地被"].includes(p.cat)) perennial += 1;
    });
    const habit = habitShare(all);
    const colors = colorShare(all);
    const checklist = buildChecklist(scheme, { seasons, habit, all });
    return {
      count: all.length,
      perennial,
      seasons,
      habit,
      colors,
      checklist,
      targetHabit: {
        evergreen: Number(targets.evergreenRatio ?? scheme.ctx?.evergreenRatio ?? 40),
        deciduous: 100 - Number(targets.evergreenRatio ?? scheme.ctx?.evergreenRatio ?? 40)
      },
      targetColors: normalizeColors(targets.colorRatio || scheme.ctx?.colorRatio || {
        white: 25, pink: 25, yellow: 15, purple: 20, foliage: 15
      })
    };
  }

  function buildChecklist(scheme, info = {}) {
    const layers = scheme.layers || {};
    const all = info.all || allPlants(scheme);
    const seasons = info.seasons || { spring: 0, summer: 0, autumn: 0, winter: 0 };
    const habit = info.habit || habitShare(all);
    const items = [];
    const push = (level, text) => items.push({ level, text });

    if (!all.length) {
      push("info", "方案尚无植物，可先生成配置或从植物库拖入。");
      return items;
    }
    if (!(layers.canopy || []).length) push("warn", "缺少骨架乔木：建议补 1–3 株常绿或庭荫树，稳住空间结构。");
    if (!(layers.shrub || []).length) push("warn", "缺少中层花灌：季相与视线层次可能偏薄。");
    if ((layers.matrix || []).length + (layers.grass || []).length < 3) {
      push("warn", "宿根/观赏草偏少：自然主义花境主体密度可能不足。");
    }
    if (!(layers.ground || []).length) push("info", "尚无地被/藤/水湿：可用麦冬、络石等缝合地表。");

    const seasonNames = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
    Object.entries(seasons).forEach(([k, v]) => {
      if (v < 0.8) push("warn", `季相缺口：${seasonNames[k]}季开花/观赏覆盖偏弱。`);
    });

    const eg = Number(habit.evergreen || 0);
    if (eg < 20) push("warn", `常绿比例约 ${eg}%，冬季结构可能偏空，可增常绿灌木或骨架。`);
    if (eg > 75) push("info", `常绿比例约 ${eg}%，可适当加入落叶季相树丰富变化。`);

    const pink = Number((colorShare(all).pink || 0));
    const purple = Number((colorShare(all).purple || 0));
    if (pink + purple > 70) push("info", "粉紫系占比偏高，可加白/黄或绿叶中性种平衡。");

    const matrixN = (layers.matrix || []).length;
    if (matrixN > 10) push("info", `宿根种类较多（${matrixN}），注意同种成片重复，避免花境碎片化。`);

    const withPrice = all.filter((p) => (p.specs || []).length || p.unitPrice != null || p.selectedSpecId).length;
    if (withPrice < all.length) {
      push("info", `有 ${all.length - withPrice} 种尚未关联规格报价，可在植物库录入后于数量表选择。`);
    }

    if (!items.some((x) => x.level === "warn")) {
      push("ok", "结构与季相校核基本通过，可进入数量与造价细化。");
    }
    return items;
  }

  /* —— 配苗数量：冠幅 → 每㎡株数 → 种植面积 → 株数 —— */
  const DEFAULT_LAYER_SHARE = {
    canopy: 10,
    shrub: 15,
    matrix: 40,
    grass: 20,
    ground: 15
  };

  function roundN(n, d = 2) {
    const f = 10 ** d;
    return Math.round((Number(n) || 0) * f) / f;
  }

  function parseHeightMid(h) {
    const nums = String(h || "").match(/[\d.]+/g);
    if (!nums || !nums.length) return null;
    const vals = nums.map(Number).filter((n) => !Number.isNaN(n));
    if (!vals.length) return null;
    return vals.length === 1 ? vals[0] : (vals[0] + vals[vals.length - 1]) / 2;
  }

  /** 缺省冠幅（m）：有录入用录入，否则按类别/高度估算成型冠幅 */
  function estimateSpread(p) {
    const raw = p.spread;
    if (raw != null && raw !== "" && !Number.isNaN(Number(raw))) return Math.max(0.08, Number(raw));
    const mid = parseHeightMid(p.h);
    switch (p.cat) {
      case "乔木":
        return roundN(mid ? Math.min(10, Math.max(2.5, mid * 0.45)) : 5, 1);
      case "灌木":
        return roundN(mid ? Math.min(3.5, Math.max(0.6, mid * 0.7)) : 1.2, 1);
      case "宿根草本":
        return roundN(mid ? Math.min(1.2, Math.max(0.25, mid * 0.55)) : 0.4, 2);
      case "观赏草":
        return roundN(mid ? Math.min(1.5, Math.max(0.3, mid * 0.5)) : 0.5, 2);
      case "地被":
        return 0.25;
      case "藤本":
        return 0.5;
      case "水湿生":
        return 0.35;
      default:
        return 0.4;
    }
  }

  /**
   * 方形：密度 = 1 / 冠幅²
   * 三角形（等边）：密度 = 1 / (冠幅² × √3/2)
   */
  function densityFromSpread(spreadM, mode = "square") {
    const s = Math.max(0.08, Number(spreadM) || 0.4);
    if (mode === "triangular") return 1 / (s * s * (Math.sqrt(3) / 2));
    return 1 / (s * s);
  }

  function defaultAreaByScale(scale) {
    return ({ S: 120, M: 350, L: 900 })[scale] || 350;
  }

  function normalizeLayerShare(share) {
    const out = { ...DEFAULT_LAYER_SHARE, ...(share || {}) };
    const sum = LAYERS.reduce((s, l) => s + Math.max(0, Number(out[l.id]) || 0), 0) || 100;
    LAYERS.forEach((l) => {
      out[l.id] = roundN((Math.max(0, Number(out[l.id]) || 0) / sum) * 100, 1);
    });
    return out;
  }

  /**
   * 品种数量表：方案中每个品种一行。
   * 株数 = ceil(该种种植面积 × 每㎡株数)
   * 面积由用户逐种填写（不自动按层分摊）；密度默认由冠幅推算。
   */
  function computeQtyPlan(scheme, opts = {}) {
    const ctx = scheme.ctx || {};
    const mode = opts.spacingMode || ctx.spacingMode || "square";
    const plantArea = Math.max(
      0,
      Number(opts.plantArea ?? ctx.plantArea ?? defaultAreaByScale(ctx.scale))
    );
    const specMap = opts.specMap || {};
    const rows = [];
    let totalCount = 0;
    let totalAssignedArea = 0;
    let totalCost = 0;
    let pricedCount = 0;
    let no = 0;
    const byLayer = {};

    LAYERS.forEach((layer) => {
      const items = scheme.layers[layer.id] || [];
      byLayer[layer.id] = { title: layer.title, species: 0, area: 0, count: 0, cost: 0 };
      items.forEach((p, idx) => {
        no += 1;
        const spread = p.spread != null && p.spread !== ""
          ? Math.max(0.08, Number(p.spread))
          : estimateSpread(p);
        const autoDensity = densityFromSpread(spread, mode);
        let density;
        if (p.densityLocked && p.density != null && p.density !== "") {
          density = Math.max(0.01, Number(p.density));
        } else if (p.density != null && p.density !== "") {
          density = Math.max(0.01, Number(p.density));
        } else {
          density = autoDensity;
        }
        const area = p.area != null && p.area !== "" ? Math.max(0, Number(p.area)) : 0;
        const count = area <= 0 ? 0 : Math.max(1, Math.ceil(area * density - 1e-9));

        const specs = Array.isArray(p.specs) && p.specs.length
          ? p.specs
          : (specMap[p.name] || []);
        let selectedSpecId = p.selectedSpecId || "";
        let specSize = p.specSize || "";
        let unitPrice = p.unitPrice != null && p.unitPrice !== "" ? Number(p.unitPrice) : null;
        if (selectedSpecId) {
          const hit = specs.find((s) => s.id === selectedSpecId);
          if (hit) {
            specSize = hit.size;
            if (!p.priceLocked) unitPrice = hit.price != null ? Number(hit.price) : unitPrice;
          }
        } else if (specs.length === 1 && !p.priceLocked) {
          selectedSpecId = specs[0].id;
          specSize = specs[0].size;
          unitPrice = specs[0].price != null ? Number(specs[0].price) : null;
        }
        if (unitPrice != null && Number.isNaN(unitPrice)) unitPrice = null;
        const cost = (unitPrice != null && count > 0) ? roundN(unitPrice * count, 2) : 0;
        if (unitPrice != null && count > 0) pricedCount += 1;

        rows.push({
          no,
          layerId: layer.id,
          layerTitle: layer.title,
          idx,
          name: p.name,
          latin: p.latin || "",
          cat: p.cat || "",
          habit: p.habit || "",
          h: p.h || "",
          spread: roundN(spread, 2),
          density: roundN(density, 2),
          densityAuto: roundN(autoDensity, 2),
          area: roundN(area, 2),
          count,
          densityLocked: !!p.densityLocked,
          areaFilled: area > 0,
          specs,
          selectedSpecId,
          specSize,
          unitPrice,
          cost,
          priceLocked: !!p.priceLocked
        });
        totalCount += count;
        totalAssignedArea += area;
        totalCost += cost;
        byLayer[layer.id].species += 1;
        byLayer[layer.id].area += area;
        byLayer[layer.id].count += count;
        byLayer[layer.id].cost += cost;
      });
    });

    Object.keys(byLayer).forEach((id) => {
      byLayer[id].area = roundN(byLayer[id].area, 2);
      byLayer[id].cost = roundN(byLayer[id].cost, 2);
    });

    return {
      plantArea: roundN(plantArea, 1),
      mode,
      rows,
      byLayer,
      totalCount,
      totalAssignedArea: roundN(totalAssignedArea, 2),
      totalCost: roundN(totalCost, 2),
      pricedCount,
      speciesCount: rows.length,
      filledCount: rows.filter((r) => r.areaFilled).length
    };
  }

  /** 为方案中每个品种补齐冠幅/密度字段（保留已填面积） */
  function syncQtyFromScheme(scheme, opts = {}) {
    const mode = opts.spacingMode || scheme.ctx?.spacingMode || "square";
    LAYERS.forEach((layer) => {
      (scheme.layers[layer.id] || []).forEach((p) => {
        if (p.spread == null || p.spread === "") p.spread = estimateSpread(p);
        if (!p.densityLocked && (p.density == null || p.density === "")) {
          p.density = roundN(densityFromSpread(p.spread, mode), 2);
        }
        if (p.area == null || p.area === "") p.area = 0;
        if (p.mix == null) p.mix = Number(p.qty || 1);
      });
    });
    scheme.ctx = scheme.ctx || {};
    if (opts.plantArea != null) scheme.ctx.plantArea = Number(opts.plantArea);
    if (opts.spacingMode) scheme.ctx.spacingMode = opts.spacingMode;
    return scheme;
  }

  /** 可选：把参考总面积均分到每个品种（用户主动触发） */
  function distributeAreaEvenly(scheme, totalArea) {
    const all = [];
    LAYERS.forEach((layer) => {
      (scheme.layers[layer.id] || []).forEach((p) => all.push(p));
    });
    if (!all.length) return scheme;
    const each = roundN(Math.max(0, Number(totalArea) || 0) / all.length, 2);
    all.forEach((p) => {
      p.area = each;
      p.areaLocked = true;
    });
    return scheme;
  }

  /** 将推算株数写回方案 */
  function applyQtyPlan(scheme, plan) {
    (plan.rows || []).forEach((r) => {
      const list = scheme.layers[r.layerId] || [];
      const p = list[r.idx];
      if (!p || p.name !== r.name) return;
      p.spread = r.spread;
      p.density = r.density;
      p.area = r.area;
      p.calcQty = r.count;
      p.qty = r.count > 0 ? r.count : p.qty;
      if (p.mix == null) p.mix = 1;
      p.selectedSpecId = r.selectedSpecId || "";
      p.specSize = r.specSize || "";
      p.unitPrice = r.unitPrice;
      p.lineCost = r.cost;
      p.priceLocked = !!r.priceLocked;
    });
    scheme.ctx = scheme.ctx || {};
    scheme.ctx.plantArea = plan.plantArea;
    scheme.ctx.spacingMode = plan.mode;
    scheme.ctx.totalCost = plan.totalCost;
    return scheme;
  }

  return {
    LAYERS,
    COLOR_KEYS,
    COLOR_LABELS,
    COLOR_CLASS,
    DEFAULT_LAYER_SHARE,
    generate,
    rebalance,
    balanceSeasons,
    analyze,
    buildChecklist,
    seasonOf,
    isEvergreen,
    colorFamily,
    normalizeColors,
    scorePlant,
    estimateSpread,
    densityFromSpread,
    defaultAreaByScale,
    normalizeLayerShare,
    computeQtyPlan,
    syncQtyFromScheme,
    distributeAreaEvenly,
    applyQtyPlan
  };
})();
