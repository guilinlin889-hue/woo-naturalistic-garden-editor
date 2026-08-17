(() => {
  const state = {
    basePlants: [],
    plants: [],
    vault: PlantVault.load(),
    filterCat: "all",
    filterScope: "all",
    filterTrait: "all",
    search: "",
    scheme: {
      name: "",
      layers: Object.fromEntries(GardenAI.LAYERS.map((l) => [l.id, []])),
      narrative: "",
      ctx: {}
    },
    activePlant: null,
    editingName: null,
    schemeId: null
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  function rebuildPlants() {
    state.plants = PlantVault.merge(state.basePlants, state.vault);
    const st = PlantVault.stats(state.vault, state.plants);
    $("#lib-count").textContent = `${st.total} · 自定义${st.custom} · 常用${st.frequent}`;
    $("#vault-stats").textContent =
      `共 ${st.total} 种（基础库 + 自定义 ${st.custom}）。常用 ${st.frequent}，收藏 ${st.favorite}，已标特色 ${st.withTraits}，有报价 ${st.withSpecs}，含项目备注 ${st.withLogs}。数据保存在本机浏览器，可导出备份。`;
  }

  function traitBadgeHTML(p) {
    return (p.traits || []).map((id) => {
      const label = PlantVault.TRAIT_MAP[id] || id;
      const soft = p.traitsInferred ? " soft" : "";
      return `<span class="tag trait${soft}" title="${p.traitsInferred ? "系统建议，可在植物库确认保存" : "特色应用"}">${escapeHtml(label)}</span>`;
    }).join("");
  }

  function readSelectedTraits() {
    return $$("#vf-traits input[data-trait]:checked").map((el) => el.dataset.trait);
  }

  function renderTraitCheckboxes(selected = [], inferred = []) {
    const root = $("#vf-traits");
    if (!root) return;
    const sel = new Set(selected);
    const soft = new Set(inferred);
    root.innerHTML = PlantVault.TRAITS.map((t) => `
      <label class="check trait-check ${soft.has(t.id) && !sel.has(t.id) ? "suggest" : ""}">
        <input type="checkbox" data-trait="${t.id}" ${sel.has(t.id) ? "checked" : ""} />
        ${escapeHtml(t.label)}${soft.has(t.id) && !sel.has(t.id) ? "<em>建议</em>" : ""}
      </label>
    `).join("");
  }

  function renderTraitFilters() {
    const root = $("#lib-traits");
    if (!root) return;
    root.innerHTML = [
      `<button type="button" class="chip ${state.filterTrait === "all" ? "on" : ""}" data-trait="all">特色·全部</button>`,
      ...PlantVault.TRAITS.map((t) =>
        `<button type="button" class="chip ${state.filterTrait === t.id ? "on" : ""}" data-trait="${t.id}">${escapeHtml(t.label)}</button>`
      )
    ].join("");
    root.querySelectorAll("[data-trait]").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.filterTrait = chip.dataset.trait;
        renderTraitFilters();
        renderLibrary();
      });
    });
  }

  function renderLibrary() {
    const list = $("#lib-list");
    const q = state.search.trim().toLowerCase();
    const items = state.plants.filter((p) => {
      if (state.filterCat !== "all" && p.cat !== state.filterCat) return false;
      if (state.filterScope === "frequent" && !p.frequent) return false;
      if (state.filterScope === "favorite" && !p.favorite) return false;
      if (state.filterScope === "custom" && p.source !== "custom") return false;
      if (state.filterScope === "logged" && !(p.projectLogs || []).length) return false;
      if (state.filterTrait !== "all" && !(p.traits || []).includes(state.filterTrait)) return false;
      if (!q) return true;
      const logs = (p.projectLogs || []).map((x) => `${x.project} ${x.performance}`).join(" ");
      const traitText = PlantVault.traitLabels(p.traits || []).join(" ");
      return `${p.name} ${p.latin} ${p.cultivar || ""} ${p.color} ${p.flower} ${p.note} ${p.generalNote || ""} ${p.traitNote || ""} ${traitText} ${PlantVault.specsSummary(p.specs || [], 8)} ${logs}`
        .toLowerCase()
        .includes(q);
    });

    list.innerHTML = items.map((p) => {
      const badges = [
        p.frequent ? `<span class="tag hot">常用</span>` : "",
        p.favorite ? `<span class="tag star">收藏</span>` : "",
        p.source === "custom" ? `<span class="tag new">新增</span>` : "",
        (p.projectLogs || []).length ? `<span class="tag">备注${p.projectLogs.length}</span>` : "",
        (p.specs || []).length ? `<span class="tag price">${escapeHtml(PlantVault.priceRangeText(p.specs) || "有报价")}</span>` : "",
        traitBadgeHTML(p)
      ].join("");
      return `
      <button type="button" class="lib-item" draggable="true" data-name="${escapeAttr(p.name)}">
        ${plantThumbHTML(p.imageUrl)}
        <span class="lib-item-body">
          <strong>${escapeHtml(p.name)}${p.cultivar ? ` <em style="font-weight:400;color:var(--mute)">${escapeHtml(p.cultivar)}</em>` : ""}</strong>
          <em>${escapeHtml(p.latin || "")}</em>
          <div class="meta">${escapeHtml(p.cat)} · ${escapeHtml(p.habit)} · ${escapeHtml(p.h)} · ${escapeHtml(p.flower)} · ${escapeHtml(p.color)}</div>
          <div class="badges">${badges}</div>
        </span>
      </button>`;
    }).join("") || `<div class="layer-empty">无匹配植物。可点「新品种」添加，或在植物库勾选特色应用。</div>`;

    list.querySelectorAll(".lib-item").forEach((el) => {
      el.addEventListener("click", () => openDialog(el.dataset.name));
      el.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plant", el.dataset.name);
        e.dataTransfer.effectAllowed = "copy";
      });
    });
  }

  async function loadPlants() {
    const res = await fetch("data/plants.json");
    const data = await res.json();
    state.basePlants = data.plants || [];
    rebuildPlants();
    log(`已载入基础库 ${state.basePlants.length} 种，并合并工作室植物库。`);
  }

  function log(msg) {
    const el = $("#ai-log");
    if (el) el.textContent = msg;
  }

  function findPlant(name) {
    return state.plants.find((p) => p.name === name);
  }

  function toneOf(p) {
    if (GardenAI.isEvergreen(p.habit)) return "evergreen";
    if (p.cat === "观赏草") return "grass";
    return "bloom";
  }

  function renderLayers() {
    const root = $("#layers");
    root.innerHTML = GardenAI.LAYERS.map((layer) => {
      const items = state.scheme.layers[layer.id] || [];
      const body = items.length
        ? items.map((p, idx) => `
            <div class="chip-plant" data-tone="${toneOf(p)}" data-jump="${layer.id}:${idx}" title="${escapeAttr(p.note || "")}">
              <b>${escapeHtml(p.name)}</b>
              <span class="qty">×${p.calcQty != null ? p.calcQty : (p.qty || 1)}</span>
              <button type="button" data-remove="${layer.id}:${idx}" aria-label="移除">×</button>
            </div>
          `).join("")
        : `<div class="layer-empty">拖入植物，或点击库中植物添加 · ${escapeHtml(layer.hint)}</div>`;
      return `
        <section class="layer" data-layer="${layer.id}">
          <div class="layer-head">
            <h3>${escapeHtml(layer.title)}</h3>
            <span>${items.length} 种</span>
          </div>
          <div class="layer-body" data-drop="${layer.id}">${body}</div>
        </section>
      `;
    }).join("");

    root.querySelectorAll("[data-remove]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const [layerId, idx] = btn.getAttribute("data-remove").split(":");
        state.scheme.layers[layerId].splice(Number(idx), 1);
        refreshScheme();
      });
    });

    root.querySelectorAll("[data-jump]").forEach((chip) => {
      chip.addEventListener("click", (e) => {
        if (e.target.closest("[data-remove]")) return;
        const [layerId, idx] = chip.getAttribute("data-jump").split(":");
        jumpToQtyRow(layerId, Number(idx));
      });
    });

    root.querySelectorAll("[data-drop]").forEach((zone) => {
      zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        zone.classList.add("drag-over");
      });
      zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("drag-over");
        const name = e.dataTransfer.getData("text/plant");
        if (name) addPlant(name, zone.getAttribute("data-drop"));
      });
    });
  }

  function refreshScheme() {
    const name = $("#scheme-name").value.trim();
    state.scheme.name = name;
    $("#scheme-title").textContent = name || "未命名配置方案";
    $("#narrative").value = state.scheme.narrative || "";
    renderLayers();
    renderAnalytics();
  }

  function getRatioOptions() {
    const colorRatio = {};
    $$("#color-sliders input[data-color]").forEach((input) => {
      colorRatio[input.dataset.color] = Number(input.value);
    });
    return {
      evergreenRatio: Number($("#evergreen-ratio").value),
      colorRatio: GardenAI.normalizeColors(colorRatio)
    };
  }

  function syncRatioLabels() {
    const eg = Number($("#evergreen-ratio").value);
    $("#evergreen-val").textContent = `${eg}%`;
    $("#evergreen-label").textContent = `${eg}%`;
    $("#deciduous-label").textContent = `${100 - eg}%`;
    $("#evergreen-bar").style.width = `${eg}%`;

    const raw = {};
    $$("#color-sliders input[data-color]").forEach((input) => {
      raw[input.dataset.color] = Number(input.value);
    });
    const norm = GardenAI.normalizeColors(raw);
    GardenAI.COLOR_KEYS.forEach((k) => {
      const label = document.querySelector(`[data-val="${k}"]`);
      if (label) label.textContent = `${norm[k]}%`;
    });
    $("#color-target-bar").innerHTML = GardenAI.COLOR_KEYS.map((k) =>
      `<span class="${GardenAI.COLOR_CLASS[k]}" style="width:${norm[k]}%" title="${GardenAI.COLOR_LABELS[k]} ${norm[k]}%"></span>`
    ).join("");
    renderAnalytics();
  }

  function stackHTML(map, keys, classMap) {
    return keys.map((k) => {
      const v = Math.max(0, Number(map[k] || 0));
      return `<span class="${classMap[k]}" style="width:${v}%" title="${k} ${v}%"></span>`;
    }).join("");
  }

  function renderAnalytics() {
    const ratios = getRatioOptions();
    const a = GardenAI.analyze(state.scheme, ratios);
    const plan = getQtyPlan();
    $("#stat-count").textContent = a.count;
    $("#stat-evergreen-pct").textContent = `${a.habit.evergreen || 0}%`;
    $("#stat-perennial").textContent = a.perennial;
    $("#stat-total-qty").textContent = plan.totalCount;
    $("#stat-total-cost").textContent = `¥${plan.totalCost || 0}`;
    const max = Math.max(1, ...Object.values(a.seasons));
    const labels = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
    $("#season-bars").innerHTML = Object.entries(a.seasons).map(([k, v]) => {
      const h = Math.max(8, Math.round((v / max) * 56));
      return `<div class="bar" style="height:${h}px"><span>${labels[k]}</span></div>`;
    }).join("");

    $("#habit-target").innerHTML = stackHTML(
      { evergreen: a.targetHabit.evergreen, deciduous: a.targetHabit.deciduous },
      ["evergreen", "deciduous"],
      { evergreen: "c-evergreen", deciduous: "c-deciduous" }
    );
    $("#habit-actual").innerHTML = stackHTML(
      { evergreen: a.habit.evergreen, deciduous: a.habit.deciduous },
      ["evergreen", "deciduous"],
      { evergreen: "c-evergreen", deciduous: "c-deciduous" }
    );
    $("#color-target").innerHTML = stackHTML(a.targetColors, GardenAI.COLOR_KEYS, GardenAI.COLOR_CLASS);
    $("#color-actual").innerHTML = stackHTML(a.colors, GardenAI.COLOR_KEYS, GardenAI.COLOR_CLASS);
    $("#color-legend-row").innerHTML = GardenAI.COLOR_KEYS.map((k) =>
      `<span><i class="${GardenAI.COLOR_CLASS[k]}"></i>${GardenAI.COLOR_LABELS[k]} ${a.colors[k] || 0}%</span>`
    ).join("");
    renderChecklist(a.checklist || []);
    renderQtyBoard(plan);
    scheduleDraftSave();
  }

  function renderChecklist(items) {
    const ul = $("#checklist-list");
    if (!ul) return;
    if (!items.length) {
      ul.innerHTML = `<li class="check-ok">暂无校核项</li>`;
      return;
    }
    ul.innerHTML = items.map((it) =>
      `<li class="check-${escapeAttr(it.level)}">${escapeHtml(it.text)}</li>`
    ).join("");
  }

  function buildSpecMap() {
    const map = {};
    state.plants.forEach((p) => {
      if (p.specs && p.specs.length) map[p.name] = p.specs;
    });
    return map;
  }

  function syncQtyCtxFromUI() {
    state.scheme.ctx = state.scheme.ctx || {};
    state.scheme.ctx.plantArea = Number($("#plant-area").value) || GardenAI.defaultAreaByScale($("#scale").value);
    state.scheme.ctx.spacingMode = $("#spacing-mode").value;
    state.scheme.ctx.scale = $("#scale").value;
  }

  function getQtyPlan() {
    syncQtyCtxFromUI();
    // 把库中最新规格挂到方案植物上，便于报价
    GardenAI.LAYERS.forEach((layer) => {
      (state.scheme.layers[layer.id] || []).forEach((p) => {
        const lib = findPlant(p.name);
        if (lib && lib.specs) p.specs = lib.specs;
      });
    });
    return GardenAI.computeQtyPlan(state.scheme, {
      plantArea: state.scheme.ctx.plantArea,
      spacingMode: state.scheme.ctx.spacingMode,
      specMap: buildSpecMap()
    });
  }

  /** 从配比方案导入/刷新品种到数量表，并跳转定位 */
  function generateQtyTableFromScheme(scroll = true) {
    syncQtyCtxFromUI();
    GardenAI.syncQtyFromScheme(state.scheme, {
      plantArea: state.scheme.ctx.plantArea,
      spacingMode: state.scheme.ctx.spacingMode
    });
    refreshScheme();
    const plan = getQtyPlan();
    if (!plan.speciesCount) {
      log("方案中还没有植物。请先在分层矩阵中添加品种，再生成数量表。");
      return;
    }
    log(`已从配比方案导入 ${plan.speciesCount} 个品种到数量统计表。\n请为每个品种填写「种植面积」，株数 = ⌈面积 × 每㎡株数⌉。`);
    if (scroll) {
      const board = $("#qty-board");
      board?.scrollIntoView({ behavior: "smooth", block: "start" });
      board?.classList.add("flash");
      setTimeout(() => board?.classList.remove("flash"), 1200);
    }
  }

  function jumpToQtyRow(layerId, idx) {
    generateQtyTableFromScheme(true);
    requestAnimationFrame(() => {
      const tr = document.querySelector(`#qty-tbody tr[data-layer="${layerId}"][data-idx="${idx}"]`);
      if (!tr) return;
      tr.scrollIntoView({ behavior: "smooth", block: "center" });
      tr.classList.add("row-flash");
      setTimeout(() => tr.classList.remove("row-flash"), 1400);
      const areaInput = tr.querySelector('input[data-field="area"]');
      if (areaInput) areaInput.focus();
    });
  }

  function renderQtyBoard(plan) {
    const p = plan || getQtyPlan();
    const modeLabel = p.mode === "triangular" ? "三角形" : "方形";
    const remain = Math.round((p.plantArea - p.totalAssignedArea) * 100) / 100;
    $("#qty-summary").innerHTML = `
      <span>方案品种 <b>${p.speciesCount}</b></span>
      <span>已填面积 <b>${p.filledCount}</b></span>
      <span>已报价品种 <b>${p.pricedCount || 0}</b></span>
      <span>参考总面积 <b>${p.plantArea}</b> ㎡</span>
      <span>已填面积合计 <b>${p.totalAssignedArea}</b> ㎡</span>
      <span>与参考差 <b>${remain}</b> ㎡</span>
      <span>株行距 <b>${modeLabel}</b></span>
      <span>推算总株数 <b>${p.totalCount}</b></span>
      <span>苗木估算造价 <b>¥${p.totalCost || 0}</b></span>
    `;

    const layerBits = GardenAI.LAYERS.map((l) => {
      const s = p.byLayer?.[l.id];
      if (!s || !s.species) return "";
      const short = l.title.replace(/^[①②③④⑤]\s*/, "");
      return `<span class="layer-pill">${escapeHtml(short)}：${s.species}种 · ${s.count}株 · <b>¥${s.cost || 0}</b></span>`;
    }).filter(Boolean).join("");
    $("#qty-layer-stats").innerHTML = layerBits || `<span class="hint">尚无品种。点上方「生成品种数量统计表」从方案导入。</span>`;

    const tbody = $("#qty-tbody");
    const tfoot = $("#qty-tfoot");
    if (!p.rows.length) {
      tbody.innerHTML = `<tr><td colspan="12" class="qty-empty">配比方案中还没有植物。<br/>请先在上方分层中选用品种，再点「生成品种数量统计表」。</td></tr>`;
      tfoot.innerHTML = "";
      return;
    }
    tbody.innerHTML = p.rows.map((r) => {
      const specOpts = (r.specs || []).map((s) =>
        `<option value="${escapeAttr(s.id)}" ${s.id === r.selectedSpecId ? "selected" : ""}>${escapeHtml(s.size)}${s.price != null ? ` · ¥${s.price}` : ""}</option>`
      ).join("");
      const imgUrl = PlantVault.normalizeImageUrl(findPlant(r.name)?.imageUrl);
      const imgCell = imgUrl
        ? `<td class="qty-img">${plantThumbHTML(imgUrl, "qty-thumb")}</td>`
        : `<td class="qty-img">—</td>`;
      return `
      <tr data-layer="${r.layerId}" data-idx="${r.idx}" id="qty-row-${r.layerId}-${r.idx}">
        <td class="num">${r.no}</td>
        <td>${escapeHtml(r.layerTitle.replace(/^[①②③④⑤]\s*/, ""))}</td>
        ${imgCell}
        <td><b>${escapeHtml(r.name)}</b></td>
        <td>${escapeHtml(r.cat)}</td>
        <td><input type="number" min="0.08" step="0.05" data-field="spread" value="${r.spread}" title="成型冠幅（m）" /></td>
        <td><input type="number" min="0.01" step="0.1" data-field="density" value="${r.density}" class="${r.densityLocked ? "locked" : ""}" title="每平米种植数量" /></td>
        <td><input type="number" min="0" step="0.1" data-field="area" value="${r.area}" class="${r.areaFilled ? "filled" : ""}" title="该品种种植面积（㎡）" placeholder="填写面积" /></td>
        <td class="count-cell num">${r.count}</td>
        <td>
          <select data-field="spec" title="选择规格" ${specOpts ? "" : "disabled"}>
            <option value="">${specOpts ? "选择规格" : "库中无报价"}</option>
            ${specOpts}
          </select>
        </td>
        <td><input type="number" min="0" step="0.5" data-field="unitPrice" value="${r.unitPrice != null ? r.unitPrice : ""}" class="${r.priceLocked ? "locked" : ""}" placeholder="单价" title="可手改单价" /></td>
        <td class="cost-cell num">${r.cost ? `¥${r.cost}` : "—"}</td>
      </tr>`;
    }).join("");
    tfoot.innerHTML = `
      <tr>
        <td colspan="8">合计（${p.speciesCount} 个品种）</td>
        <td class="num"><b>${p.totalCount}</b></td>
        <td colspan="2"></td>
        <td class="cost-cell num"><b>¥${p.totalCost || 0}</b></td>
      </tr>`;

    tbody.querySelectorAll("input[data-field], select[data-field]").forEach((input) => {
      input.addEventListener("change", () => {
        const tr = input.closest("tr");
        const layerId = tr.dataset.layer;
        const idx = Number(tr.dataset.idx);
        const plant = state.scheme.layers[layerId]?.[idx];
        if (!plant) return;
        const field = input.dataset.field;
        if (field === "spread") {
          plant.spread = Number(input.value);
          plant.densityLocked = false;
          plant.density = GardenAI.densityFromSpread(plant.spread, $("#spacing-mode").value);
        } else if (field === "density") {
          plant.density = Number(input.value);
          plant.densityLocked = true;
        } else if (field === "area") {
          plant.area = Number(input.value);
        } else if (field === "spec") {
          plant.selectedSpecId = input.value;
          plant.priceLocked = false;
          const lib = findPlant(plant.name);
          const hit = (lib?.specs || plant.specs || []).find((s) => s.id === input.value);
          if (hit) {
            plant.specSize = hit.size;
            plant.unitPrice = hit.price;
          } else {
            plant.specSize = "";
            plant.unitPrice = null;
          }
        } else if (field === "unitPrice") {
          plant.unitPrice = input.value === "" ? null : Number(input.value);
          plant.priceLocked = true;
        }
        renderAnalytics();
      });
    });
  }

  function applyQtyToScheme() {
    const plan = getQtyPlan();
    if (!plan.speciesCount) {
      log("数量表为空，请先从方案生成品种表。");
      return;
    }
    if (!plan.filledCount) {
      log("请先为各品种填写种植面积，再确认写入株数。");
      return;
    }
    GardenAI.applyQtyPlan(state.scheme, plan);
    refreshScheme();
    log(`已写入株数与造价：${plan.filledCount}/${plan.speciesCount} 种有面积，合计 ${plan.totalCount} 株，估算 ¥${plan.totalCost || 0}。`);
  }

  function readPreferredTraits() {
    return $$("#topic-traits input[data-trait]:checked").map((el) => el.dataset.trait);
  }

  function renderTopicTraits() {
    const root = $("#topic-traits");
    if (!root) return;
    root.innerHTML = PlantVault.TRAITS.map((t) => `
      <label class="check trait-check">
        <input type="checkbox" data-trait="${t.id}" />
        ${escapeHtml(t.label)}
      </label>
    `).join("");
  }

  function captureSnapshot() {
    syncQtyCtxFromUI();
    const ratios = getRatioOptions();
    return {
      name: $("#scheme-name").value.trim(),
      narrative: $("#narrative").value,
      layers: JSON.parse(JSON.stringify(state.scheme.layers)),
      ctx: {
        ...state.scheme.ctx,
        sun: $("#sun").value,
        moisture: $("#moisture").value,
        style: $("#style").value,
        scale: $("#scale").value,
        evergreenRatio: ratios.evergreenRatio,
        colorRatio: ratios.colorRatio,
        preferredTraits: readPreferredTraits()
      },
      ui: {
        plantArea: $("#plant-area").value,
        spacingMode: $("#spacing-mode").value,
        prompt: $("#prompt").value
      }
    };
  }

  function applySnapshot(snap) {
    if (!snap) return;
    state.scheme.layers = snap.layers || Object.fromEntries(GardenAI.LAYERS.map((l) => [l.id, []]));
    state.scheme.narrative = snap.narrative || "";
    state.scheme.ctx = snap.ctx || {};
    $("#scheme-name").value = snap.name || "";
    $("#narrative").value = snap.narrative || "";
    if (snap.ctx?.sun) $("#sun").value = snap.ctx.sun;
    if (snap.ctx?.moisture) $("#moisture").value = snap.ctx.moisture;
    if (snap.ctx?.style) $("#style").value = snap.ctx.style;
    if (snap.ctx?.scale) $("#scale").value = snap.ctx.scale;
    if (snap.ctx?.evergreenRatio != null) $("#evergreen-ratio").value = snap.ctx.evergreenRatio;
    if (snap.ui?.plantArea) $("#plant-area").value = snap.ui.plantArea;
    else if (snap.ctx?.plantArea) $("#plant-area").value = snap.ctx.plantArea;
    if (snap.ui?.spacingMode) $("#spacing-mode").value = snap.ui.spacingMode;
    if (snap.ui?.prompt != null) $("#prompt").value = snap.ui.prompt;
    if (snap.ctx?.colorRatio) {
      GardenAI.COLOR_KEYS.forEach((k) => {
        const input = document.querySelector(`#color-sliders input[data-color="${k}"]`);
        if (input && snap.ctx.colorRatio[k] != null) input.value = snap.ctx.colorRatio[k];
      });
    }
    $$("#topic-traits input[data-trait]").forEach((el) => {
      el.checked = (snap.ctx?.preferredTraits || []).includes(el.dataset.trait);
    });
    syncRatioLabels();
    refreshScheme();
  }

  let draftTimer = null;
  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try { SchemeStore.saveDraft(captureSnapshot()); } catch (_) { /* ignore */ }
    }, 800);
  }

  function saveCurrentScheme() {
    const title = $("#scheme-name").value.trim() || `方案_${new Date().toLocaleString("zh-CN")}`;
    if (!$("#scheme-name").value.trim()) $("#scheme-name").value = title;
    const row = SchemeStore.upsert({
      id: state.schemeId || undefined,
      title,
      createdAt: state.schemeId ? (SchemeStore.get(state.schemeId)?.createdAt) : undefined,
      snapshot: captureSnapshot()
    });
    state.schemeId = row.id;
    log(`方案已保存：「${row.title}」。可在「我的方案」中随时加载。`);
    return row;
  }

  function openSchemesDialog() {
    renderSchemesList();
    $("#schemes-dialog").showModal();
  }

  function renderSchemesList() {
    const list = $("#schemes-list");
    const rows = SchemeStore.list();
    if (!rows.length) {
      list.innerHTML = `<div class="qty-empty">暂无已存方案。编辑后点顶部「保存方案」即可归档。</div>`;
      return;
    }
    list.innerHTML = rows.map((s) => `
      <div class="scheme-item">
        <div>
          <strong>${escapeHtml(s.title)}</strong>
          <div class="meta">更新于 ${escapeHtml(String(s.updatedAt || "").replace("T", " ").slice(0, 19))}</div>
        </div>
        <div class="scheme-item-actions">
          <button type="button" class="btn tiny" data-load-scheme="${escapeAttr(s.id)}">加载</button>
          <button type="button" class="btn tiny ghost" data-del-scheme="${escapeAttr(s.id)}">删除</button>
        </div>
      </div>
    `).join("");
    list.querySelectorAll("[data-load-scheme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-load-scheme");
        const row = SchemeStore.get(id);
        if (!row) return;
        state.schemeId = id;
        applySnapshot(row.snapshot);
        $("#schemes-dialog").close();
        log(`已加载方案：「${row.title}」`);
      });
    });
    list.querySelectorAll("[data-del-scheme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-scheme");
        if (!confirm("确认删除该存档？")) return;
        SchemeStore.remove(id);
        if (state.schemeId === id) state.schemeId = null;
        renderSchemesList();
      });
    });
  }

  function printScheme() {
    document.body.classList.add("printing");
    window.print();
    setTimeout(() => document.body.classList.remove("printing"), 500);
  }

  function splitAreaToSpecies() {
    const total = Number($("#plant-area").value) || 0;
    const n = GardenAI.LAYERS.reduce((s, l) => s + (state.scheme.layers[l.id] || []).length, 0);
    if (!n) {
      log("请先从方案导入品种。");
      return;
    }
    if (!confirm(`将参考总面积 ${total}㎡ 平均分给 ${n} 个品种（每种约 ${(total / n).toFixed(2)}㎡）？\n已填写的面积会被覆盖。`)) return;
    GardenAI.distributeAreaEvenly(state.scheme, total);
    refreshScheme();
    log(`已将 ${total}㎡ 均分到 ${n} 个品种。可再按现场微调各种面积。`);
  }

  function densifyFromSpread() {
    const mode = $("#spacing-mode").value;
    GardenAI.LAYERS.forEach((layer) => {
      (state.scheme.layers[layer.id] || []).forEach((p) => {
        p.densityLocked = false;
        if (p.spread == null) p.spread = GardenAI.estimateSpread(p);
        p.density = GardenAI.densityFromSpread(p.spread, mode);
      });
    });
    renderAnalytics();
    log("已按各品种冠幅重算每㎡株数。");
  }

  function defaultLayerFor(p) {
    const hit = GardenAI.LAYERS.find((l) => l.cats.includes(p.cat));
    return hit ? hit.id : "matrix";
  }

  function addPlant(name, layerId, qty) {
    const p = findPlant(name);
    if (!p) return;
    const id = layerId || defaultLayerFor(p);
    const layerMeta = GardenAI.LAYERS.find((l) => l.id === id);
    const list = state.scheme.layers[id] || (state.scheme.layers[id] = []);
    const exist = list.find((x) => x.name === name);
    const addQty = Number(qty || layerMeta.defaultQty || 1);
    if (exist) {
      exist.mix = Number(exist.mix || exist.qty || 1) + addQty;
      exist.qty = Number(exist.qty || 1) + addQty;
    } else {
      const spread = p.spread != null && p.spread !== "" ? Number(p.spread) : GardenAI.estimateSpread(p);
      const row = {
        ...p,
        qty: addQty,
        mix: addQty,
        spread,
        density: p.density != null && p.density !== "" ? Number(p.density) : undefined,
        imageUrl: PlantVault.normalizeImageUrl(p.imageUrl) || undefined
      };
      if (row.density == null) delete row.density;
      list.push(row);
    }
    refreshScheme();
    log(`已加入「${name}」到 ${layerMeta.title}`);
  }

  function openDialog(name) {
    const p = findPlant(name);
    if (!p) return;
    state.activePlant = p;
    $("#dlg-title").textContent = p.cultivar ? `${p.name}（${p.cultivar}）` : p.name;
    $("#dlg-meta").textContent = `${p.latin || ""} ｜ ${p.cat} ｜ ${p.habit} ｜ 高 ${p.h} ｜ 冠幅约 ${GardenAI.estimateSpread(p)}m ｜ ${p.flower} ｜ ${p.color}`;
    const traitLine = [
      PlantVault.traitLabels(p.traits || []).join(" · "),
      p.traitNote || ""
    ].filter(Boolean).join(" ｜ ");
    $("#dlg-note").textContent = [
      traitLine ? `特色应用：${traitLine}${p.traitsInferred ? "（系统建议，可编辑确认）" : ""}` : "",
      p.note,
      p.generalNote ? `库备注：${p.generalNote}` : ""
    ].filter(Boolean).join("\n") || "暂无备注";
    const specs = p.specs || [];
    const kind = PlantVault.specKindForCat(p.cat);
    $("#dlg-specs").innerHTML = specs.length
      ? `<div class="dlg-specs-title">${escapeHtml(PlantVault.specLabelForKind(kind))}报价</div>
         <ul>${specs.map((s) =>
           `<li><b>${escapeHtml(s.size)}</b> · ${s.price != null ? `¥${s.price}` : "待询价"}${s.note ? ` · ${escapeHtml(s.note)}` : ""}</li>`
         ).join("")}</ul>`
      : `<div class="hint">尚未录入规格价格，可在植物库中添加。</div>`;
    const logs = (p.projectLogs || []).slice(0, 4).map((x) =>
      `<div class="log-item"><b>${escapeHtml(x.project)}</b> ${escapeHtml(x.year)} · 评分${x.rating}<br/>${escapeHtml(x.performance)}</div>`
    ).join("");
    $("#dlg-logs").innerHTML = logs || "";
    $("#dlg-fav").textContent = p.favorite ? "取消收藏" : "收藏";
    const sel = $("#dlg-layer");
    sel.innerHTML = GardenAI.LAYERS.map((l) =>
      `<option value="${l.id}" ${l.cats.includes(p.cat) ? "selected" : ""}>${l.title}</option>`
    ).join("");
    $("#dlg-qty").value = GardenAI.LAYERS.find((l) => l.cats.includes(p.cat))?.defaultQty || 3;
    $("#plant-dialog").showModal();
  }

  function applyGenerated(scheme, preface) {
    const keep = {
      plantArea: Number($("#plant-area").value) || state.scheme.ctx?.plantArea,
      spacingMode: $("#spacing-mode").value || state.scheme.ctx?.spacingMode || "square"
    };
    state.scheme.layers = scheme.layers;
    state.scheme.narrative = scheme.narrative;
    state.scheme.ctx = { ...scheme.ctx, ...keep };
    if (!$("#scheme-name").value) {
      const auto = ({
        meadow: "草甸织境",
        woodland: "林缘自然花园",
        healing: "芳香疗愈花园",
        season: "四季花境"
      })[scheme.ctx.style] || "自然主义配置";
      $("#scheme-name").value = auto;
    }
    refreshScheme();
    log(`${preface}\n${(scheme.log || []).join("\n")}\n可点「生成品种数量统计表」填写各种种植面积并统计株数。`);
  }

  function runAI() {
    const ratios = getRatioOptions();
    const scheme = GardenAI.generate(state.plants, {
      sun: $("#sun").value,
      moisture: $("#moisture").value,
      style: $("#style").value,
      scale: $("#scale").value,
      prompt: $("#prompt").value,
      evergreenRatio: ratios.evergreenRatio,
      colorRatio: ratios.colorRatio,
      preferredTraits: readPreferredTraits(),
      preferredTraitLabels: readPreferredTraits().map((id) => PlantVault.TRAIT_MAP[id] || id)
    });
    if (scheme.ctx.sun) $("#sun").value = scheme.ctx.sun;
    if (scheme.ctx.moisture) $("#moisture").value = scheme.ctx.moisture;
    if (scheme.ctx.style) $("#style").value = scheme.ctx.style;
    if (scheme.ctx.scale) $("#scale").value = scheme.ctx.scale;
    if (scheme.ctx.evergreenRatio != null) {
      $("#evergreen-ratio").value = scheme.ctx.evergreenRatio;
      syncRatioLabels();
    }
    applyGenerated(scheme, "已按比例生成（常用/收藏植物会优先）：");
  }

  function runRebalance() {
    const ratios = getRatioOptions();
    const scheme = GardenAI.rebalance(state.scheme, state.plants, {
      sun: $("#sun").value,
      moisture: $("#moisture").value,
      style: $("#style").value,
      scale: $("#scale").value,
      evergreenRatio: ratios.evergreenRatio,
      colorRatio: ratios.colorRatio
    });
    state.scheme = scheme;
    refreshScheme();
    log(`已按当前比例重配。\n目标常绿 ${ratios.evergreenRatio}%\n${(scheme.log || []).slice(-3).join("\n")}`);
  }

  function runBalance() {
    const { scheme, additions } = GardenAI.balanceSeasons(state.scheme, state.plants);
    state.scheme = scheme;
    refreshScheme();
    log(additions.length
      ? `季相补全：${additions.join("，")}`
      : "四季覆盖已较均衡，无需强制补种。");
  }

  function clearScheme() {
    state.scheme.layers = Object.fromEntries(GardenAI.LAYERS.map((l) => [l.id, []]));
    state.scheme.narrative = "";
    state.schemeId = null;
    refreshScheme();
    log("方案已清空。");
  }

  function exportJSON() {
    const ratios = getRatioOptions();
    const qtyPlan = getQtyPlan();
    const payload = {
      title: $("#scheme-name").value || "自然主义花园配置",
      createdAt: new Date().toISOString(),
      conditions: state.scheme.ctx,
      ratios,
      preferredTraits: readPreferredTraits(),
      narrative: $("#narrative").value,
      layers: state.scheme.layers,
      analytics: GardenAI.analyze(state.scheme, ratios),
      qtyPlan: {
        plantArea: qtyPlan.plantArea,
        mode: qtyPlan.mode,
        totalCount: qtyPlan.totalCount,
        totalAssignedArea: qtyPlan.totalAssignedArea,
        totalCost: qtyPlan.totalCost,
        rows: qtyPlan.rows
      }
    };
    download(JSON.stringify(payload, null, 2), `${payload.title}.json`, "application/json");
  }

  function csvImageCell(url) {
    const u = PlantVault.normalizeImageUrl(url);
    if (!u) return "";
    if (u.startsWith("data:")) return `(embedded ${Math.round(u.length / 1024)}KB)`;
    return u;
  }

  function exportCSV() {
    const plan = getQtyPlan();
    const byKey = new Map(plan.rows.map((r) => [`${r.layerId}:${r.idx}`, r]));
    const rows = [["序号", "层级", "图片", "中文名", "拉丁名", "类别", "常绿落叶", "高度", "冠幅m", "每㎡株数", "种植面积㎡", "推算株数", "规格", "单价", "金额", "花期", "花色", "备注"]];
    let no = 0;
    GardenAI.LAYERS.forEach((layer) => {
      (state.scheme.layers[layer.id] || []).forEach((p, idx) => {
        no += 1;
        const q = byKey.get(`${layer.id}:${idx}`) || {};
        rows.push([
          no, layer.title, csvImageCell(findPlant(p.name)?.imageUrl || p.imageUrl), p.name, p.latin, p.cat, p.habit, p.h,
          q.spread ?? p.spread ?? "",
          q.density ?? p.density ?? "",
          q.area ?? p.area ?? "",
          q.count ?? p.calcQty ?? "",
          q.specSize ?? p.specSize ?? "",
          q.unitPrice ?? p.unitPrice ?? "",
          q.cost ?? p.lineCost ?? "",
          p.flower, p.color, p.note
        ]);
      });
    });
    rows.push(["", "", "", "合计", "", "", "", "", "", "", plan.totalAssignedArea, plan.totalCount, "", "", plan.totalCost, "", "", ""]);
    const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n");
    const title = $("#scheme-name").value || "自然主义花园配置";
    download("\uFEFF" + csv, `${title}_品种数量造价表.csv`, "text/csv");
  }

  function csvEscape(v) {
    const s = String(v ?? "");
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function download(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function plantThumbHTML(url, className = "plant-thumb") {
    const u = PlantVault.normalizeImageUrl(url);
    if (!u) return `<span class="${className} is-empty" aria-hidden="true"></span>`;
    return `<img class="${className}" src="${escapeAttr(u)}" alt="" loading="lazy" />`;
  }

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }
  function escapeAttr(s) { return escapeHtml(s).replace(/\n/g, " "); }

  /* —— Vault UI —— */
  function openVault(prefillName) {
    renderVaultList(prefillName);
    if (prefillName) fillVaultForm(prefillName);
    else resetVaultForm();
    $("#vault-dialog").showModal();
  }

  function renderVaultList(activeName) {
    const list = $("#vault-list");
    const prioritized = [...state.plants].sort((a, b) => {
      const sa = (a.frequent ? 4 : 0) + (a.favorite ? 2 : 0) + (a.source === "custom" ? 1 : 0) + ((a.projectLogs || []).length ? 1 : 0);
      const sb = (b.frequent ? 4 : 0) + (b.favorite ? 2 : 0) + (b.source === "custom" ? 1 : 0) + ((b.projectLogs || []).length ? 1 : 0);
      return sb - sa || a.name.localeCompare(b.name, "zh");
    });
    list.innerHTML = prioritized.map((p) => `
      <button type="button" class="vault-item ${p.name === activeName ? "on" : ""}" data-name="${escapeAttr(p.name)}">
        ${plantThumbHTML(p.imageUrl)}
        <span class="vault-item-body">
          <strong>${escapeHtml(p.name)}</strong>
          <div class="meta">${escapeHtml(p.cat)} · ${p.source === "custom" ? "自定义" : "基础库"} · 备注${(p.projectLogs || []).length} · ${p.frequent ? "常用" : "普通"}${(p.specs || []).length ? ` · ${PlantVault.priceRangeText(p.specs) || "有报价"}` : ""}${(p.traits || []).length ? ` · ${PlantVault.traitLabels(p.traits).slice(0, 2).join("/")}` : ""}</div>
        </span>
      </button>
    `).join("");
    list.querySelectorAll(".vault-item").forEach((el) => {
      el.addEventListener("click", () => fillVaultForm(el.dataset.name));
    });
  }

  function updateSpecsHint() {
    const cat = $("#vf-cat")?.value || "宿根草本";
    const kind = PlantVault.specKindForCat(cat);
    const hint = $("#vf-specs-hint");
    const col = $("#vf-spec-col");
    if (col) col.textContent = PlantVault.specLabelForKind(kind);
    if (hint) {
      hint.innerHTML = kind === "height"
        ? `当前类别为<strong>${escapeHtml(cat)}</strong>：按<strong>高度规格</strong>报价（如 H1.5-2m）。可添加多档不同高度对应不同价格。`
        : `当前类别为<strong>${escapeHtml(cat)}</strong>：按<strong>花盆规格</strong>报价（如 1加仑、15cm盆）。可添加多档盆径/加仑对应不同价格。`;
    }
    const list = $("#vf-spec-datalist");
    if (list) {
      list.innerHTML = PlantVault.specPresetsForCat(cat)
        .map((s) => `<option value="${escapeAttr(s)}"></option>`)
        .join("");
    }
  }

  function renderSpecsEditor(specs = []) {
    updateSpecsHint();
    const body = $("#vf-specs-body");
    if (!body) return;
    const rows = specs.length ? specs : [];
    if (!rows.length) {
      body.innerHTML = `<tr class="vf-specs-empty"><td colspan="4">暂无规格。点「添加规格」或「填入常用规格档」。</td></tr>`;
      return;
    }
    body.innerHTML = rows.map((s, i) => `
      <tr data-spec-idx="${i}">
        <td><input type="text" list="vf-spec-datalist" data-field="size" value="${escapeAttr(s.size || "")}" placeholder="如：1加仑 / H1.5-2m" /></td>
        <td><input type="number" min="0" step="0.5" data-field="price" value="${s.price != null ? s.price : ""}" placeholder="单价" /></td>
        <td><input type="text" data-field="note" value="${escapeAttr(s.note || "")}" placeholder="可选" /></td>
        <td><button type="button" class="btn tiny ghost" data-spec-del="${i}" title="删除">×</button></td>
      </tr>
    `).join("");
    body.querySelectorAll("[data-spec-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = readSpecsFromEditor();
        next.splice(Number(btn.getAttribute("data-spec-del")), 1);
        renderSpecsEditor(next);
      });
    });
  }

  function readSpecsFromEditor() {
    const cat = $("#vf-cat")?.value || "宿根草本";
    const kind = PlantVault.specKindForCat(cat);
    return [...document.querySelectorAll("#vf-specs-body tr[data-spec-idx]")].map((tr) => ({
      id: tr.dataset.specId || undefined,
      kind,
      size: tr.querySelector('[data-field="size"]')?.value.trim() || "",
      price: tr.querySelector('[data-field="price"]')?.value,
      note: tr.querySelector('[data-field="note"]')?.value.trim() || "",
      unit: "元/株"
    }));
  }

  function addSpecRow(presetSize = "") {
    const rows = readSpecsFromEditor();
    const cat = $("#vf-cat")?.value || "宿根草本";
    rows.push({
      kind: PlantVault.specKindForCat(cat),
      size: presetSize,
      price: "",
      note: "",
      unit: "元/株"
    });
    renderSpecsEditor(rows);
  }

  function fillSpecPresets() {
    const cat = $("#vf-cat")?.value || "宿根草本";
    const presets = PlantVault.specPresetsForCat(cat);
    const existing = readSpecsFromEditor().filter((r) => r.size || r.price !== "");
    const have = new Set(existing.map((r) => r.size));
    const merged = [
      ...existing,
      ...presets.filter((s) => !have.has(s)).map((size) => ({
        kind: PlantVault.specKindForCat(cat),
        size,
        price: "",
        note: "",
        unit: "元/株"
      }))
    ];
    renderSpecsEditor(merged);
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) {
        reject(new Error("请选择图片文件"));
        return;
      }
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const max = 400;
        let { width: w, height: h } = img;
        const scale = Math.min(1, max / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        const approxBytes = Math.ceil((dataUrl.length - "data:image/jpeg;base64,".length) * 0.75);
        if (approxBytes > 200 * 1024) {
          reject(new Error("压缩后仍超过 200KB，请换更小的图或改用外链"));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error("无法读取图片"));
      };
      img.src = objUrl;
    });
  }

  function setVaultImagePreview(url) {
    const box = $("#vf-image-preview");
    const normalized = PlantVault.normalizeImageUrl(url);
    $("#vf-image-url").value = normalized.startsWith("data:") ? "" : normalized;
    box.dataset.url = normalized;
    if (!normalized) {
      box.innerHTML = `<span class="vf-image-placeholder">暂无图片</span>`;
      return;
    }
    box.innerHTML = `<img src="${escapeAttr(normalized)}" alt="" />`;
  }

  function readVaultImageUrl() {
    const fromPreview = $("#vf-image-preview")?.dataset?.url || "";
    const typed = PlantVault.normalizeImageUrl($("#vf-image-url")?.value || "");
    // Prefer typed http(s) if user edited URL; else preview (may be data URL)
    if (typed) return typed;
    return PlantVault.normalizeImageUrl(fromPreview);
  }

  function previewVaultImageFromUrlField() {
    const typed = PlantVault.normalizeImageUrl($("#vf-image-url")?.value || "");
    if (typed) setVaultImagePreview(typed);
  }

  function resetVaultForm() {
    state.editingName = null;
    $("#vault-form-title").textContent = "新增植物 / 新优品种";
    $("#vf-id").value = "";
    $("#vf-name").value = "";
    $("#vf-cultivar").value = "";
    $("#vf-latin").value = "";
    $("#vf-cat").value = "宿根草本";
    $("#vf-habit").value = "落叶(宿根)";
    $("#vf-life").value = "宿根草本";
    $("#vf-h").value = "";
    $("#vf-spread").value = "";
    $("#vf-density").value = "";
    $("#vf-flower").value = "";
    $("#vf-color").value = "";
    $("#vf-use").value = "";
    $("#vf-note").value = "";
    $("#vf-general").value = "";
    $("#vf-trait-note").value = "";
    renderTraitCheckboxes([]);
    renderSpecsEditor([]);
    $("#vf-frequent").checked = true;
    $("#vf-favorite").checked = false;
    $("#vl-project").value = $("#scheme-name").value || "";
    $("#vl-year").value = String(new Date().getFullYear());
    $("#vl-place").value = "上海";
    $("#vl-rating").value = "4";
    $("#vl-performance").value = "";
    $("#vault-log-list").innerHTML = "";
    $("#vf-delete").style.display = "none";
    if ($("#vf-image-file")) $("#vf-image-file").value = "";
    setVaultImagePreview("");
  }

  function fillVaultForm(name) {
    const p = findPlant(name);
    if (!p) return;
    state.editingName = name;
    $("#vault-form-title").textContent = p.source === "custom" ? "编辑自定义植物" : "编辑库备注（基础种）";
    $("#vf-id").value = p.id || "";
    $("#vf-name").value = p.name;
    $("#vf-name").readOnly = p.source !== "custom";
    $("#vf-cultivar").value = p.cultivar || "";
    $("#vf-latin").value = p.latin || "";
    $("#vf-cat").value = p.cat || "宿根草本";
    $("#vf-habit").value = p.habit || "落叶";
    $("#vf-life").value = p.life || "";
    $("#vf-h").value = p.h || "";
    $("#vf-spread").value = p.spread != null ? p.spread : "";
    $("#vf-density").value = p.density != null ? p.density : "";
    $("#vf-flower").value = p.flower || "";
    $("#vf-color").value = p.color || "";
    $("#vf-use").value = p.use || "";
    if ($("#vf-image-file")) $("#vf-image-file").value = "";
    setVaultImagePreview(p.imageUrl || "");
    // strip appended vault note for editing base note field on custom; for base keep original from basePlants
    const base = state.basePlants.find((x) => x.name === name);
    $("#vf-note").value = p.source === "custom" ? (state.vault.customs[name]?.note || "") : (base?.note || "");
    $("#vf-general").value = PlantVault.getOverlay(state.vault, name).generalNote || "";
    const ov = PlantVault.getOverlay(state.vault, name);
    const customTraits = p.source === "custom" ? state.vault.customs[name]?.traits : undefined;
    const hasSavedTraits = Array.isArray(ov.traits) || Array.isArray(customTraits);
    const savedTraits = PlantVault.normalizeTraits(
      Array.isArray(ov.traits) ? ov.traits : (Array.isArray(customTraits) ? customTraits : [])
    );
    const inferred = hasSavedTraits ? [] : PlantVault.inferTraits({
      ...p,
      note: $("#vf-note").value,
      generalNote: $("#vf-general").value
    });
    renderTraitCheckboxes(hasSavedTraits ? savedTraits : inferred, inferred);
    $("#vf-trait-note").value = ov.traitNote || (p.source === "custom" ? (state.vault.customs[name]?.traitNote || "") : "") || "";
    const specs = Array.isArray(ov.specs)
      ? ov.specs
      : (p.source === "custom" ? (state.vault.customs[name]?.specs || []) : (p.specs || []));
    renderSpecsEditor(PlantVault.normalizeSpecs(specs));
    $("#vf-frequent").checked = !!p.frequent;
    $("#vf-favorite").checked = !!p.favorite;
    $("#vl-project").value = $("#scheme-name").value || "";
    $("#vl-year").value = String(new Date().getFullYear());
    renderVaultLogs(name);
    $("#vf-delete").style.display = p.source === "custom" ? "inline-flex" : "none";
    renderVaultList(name);
  }

  function renderVaultLogs(name) {
    const ov = PlantVault.getOverlay(state.vault, name);
    $("#vault-log-list").innerHTML = (ov.projectLogs || []).map((x) => `
      <div class="log-item">
        <b>${escapeHtml(x.project)}</b> ${escapeHtml(x.year)} · ${escapeHtml(x.place || "")} · 评分${x.rating}<br/>
        ${escapeHtml(x.performance)}
        <button type="button" data-del-log="${escapeAttr(x.id)}" title="删除">×</button>
      </div>
    `).join("") || `<div class="hint">尚无项目表现备注。</div>`;
    $("#vault-log-list").querySelectorAll("[data-del-log]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.vault = PlantVault.removeProjectLog(state.vault, name, btn.getAttribute("data-del-log"));
        rebuildPlants();
        renderVaultLogs(name);
        renderLibrary();
      });
    });
  }

  function saveVaultForm(e) {
    e.preventDefault();
    const name = $("#vf-name").value.trim();
    if (!name) return;
    const existing = findPlant(name);
    const isCustom = !existing || existing.source === "custom" || !state.basePlants.some((p) => p.name === name);

    if (isCustom) {
      state.vault = PlantVault.upsertCustom(state.vault, {
        id: $("#vf-id").value || undefined,
        name,
        cultivar: $("#vf-cultivar").value.trim(),
        latin: $("#vf-latin").value.trim(),
        cat: $("#vf-cat").value,
        habit: $("#vf-habit").value,
        life: $("#vf-life").value.trim(),
        h: $("#vf-h").value.trim(),
        spread: $("#vf-spread").value,
        density: $("#vf-density").value,
        flower: $("#vf-flower").value.trim(),
        color: $("#vf-color").value.trim(),
        use: $("#vf-use").value.trim(),
        imageUrl: readVaultImageUrl(),
        note: $("#vf-note").value.trim(),
        traits: readSelectedTraits(),
        traitNote: $("#vf-trait-note").value.trim(),
        specs: readSpecsFromEditor(),
        favorite: $("#vf-favorite").checked,
        frequent: $("#vf-frequent").checked,
        generalNote: $("#vf-general").value.trim()
      });
    } else if ($("#vf-cultivar").value.trim()) {
      // allow creating cultivar as custom with related species name variant
      // if editing base plant, cultivar stays in overlay general note unless they change name
    }

    const ovPatch = {
      favorite: $("#vf-favorite").checked,
      frequent: $("#vf-frequent").checked,
      generalNote: $("#vf-general").value.trim(),
      traits: readSelectedTraits(),
      traitNote: $("#vf-trait-note").value.trim(),
      specs: readSpecsFromEditor(),
      imageUrl: readVaultImageUrl()
    };
    if ($("#vf-spread").value !== "") ovPatch.spread = Number($("#vf-spread").value);
    else ovPatch.spread = "";
    if ($("#vf-density").value !== "") ovPatch.density = Number($("#vf-density").value);
    else ovPatch.density = "";

    state.vault = PlantVault.setOverlay(state.vault, name, ovPatch);

    rebuildPlants();
    renderLibrary();
    fillVaultForm(name);
    log(`植物库已更新：${name}`);
    if (PlantVault.estimateVaultBytes(state.vault) > 4_500_000) {
      log("植物库体积较大，建议部分图片改用外链或清除。");
    }
  }

  function addLogFromForm() {
    const name = $("#vf-name").value.trim() || state.editingName;
    if (!name) {
      alert("请先填写并保存植物名称");
      return;
    }
    // ensure plant exists in vault overlays at least
    if (!findPlant(name)) {
      alert("请先保存植物，再追加表现备注");
      return;
    }
    const performance = $("#vl-performance").value.trim();
    if (!performance) {
      alert("请填写表现说明");
      return;
    }
    state.vault = PlantVault.addProjectLog(state.vault, name, {
      project: $("#vl-project").value.trim() || "未命名项目",
      year: $("#vl-year").value.trim() || String(new Date().getFullYear()),
      place: $("#vl-place").value.trim(),
      rating: $("#vl-rating").value,
      performance
    });
    // also mark frequent lightly
    state.vault = PlantVault.setOverlay(state.vault, name, { frequent: true });
    rebuildPlants();
    renderLibrary();
    renderVaultLogs(name);
    $("#vl-performance").value = "";
    log(`已为「${name}」追加项目表现备注。`);
  }

  function bind() {
    $("#search").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderLibrary();
    });
    $$(".lib-filters .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $$(".lib-filters .chip").forEach((c) => c.classList.remove("on"));
        chip.classList.add("on");
        state.filterCat = chip.dataset.cat;
        renderLibrary();
      });
    });
    $$(".lib-scope .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $$(".lib-scope .chip").forEach((c) => c.classList.remove("on"));
        chip.classList.add("on");
        state.filterScope = chip.dataset.scope;
        renderLibrary();
      });
    });
    $("#btn-ai").addEventListener("click", runAI);
    $("#btn-rebalance").addEventListener("click", runRebalance);
    $("#btn-balance").addEventListener("click", runBalance);
    $("#btn-clear").addEventListener("click", clearScheme);
    $("#btn-export-json").addEventListener("click", exportJSON);
    $("#btn-export-csv").addEventListener("click", exportCSV);
    $("#btn-save-scheme").addEventListener("click", saveCurrentScheme);
    $("#btn-schemes").addEventListener("click", openSchemesDialog);
    $("#schemes-close").addEventListener("click", () => $("#schemes-dialog").close());
    $("#btn-print").addEventListener("click", printScheme);
    $("#scheme-name").addEventListener("input", refreshScheme);
    $("#narrative").addEventListener("input", (e) => {
      state.scheme.narrative = e.target.value;
    });
    $("#evergreen-ratio").addEventListener("input", syncRatioLabels);
    $$("#color-sliders input[data-color]").forEach((input) => {
      input.addEventListener("input", syncRatioLabels);
    });
    $("#dlg-add").addEventListener("click", () => {
      if (!state.activePlant) return;
      addPlant(state.activePlant.name, $("#dlg-layer").value, $("#dlg-qty").value);
    });
    $("#dlg-edit").addEventListener("click", () => {
      if (!state.activePlant) return;
      $("#plant-dialog").close();
      openVault(state.activePlant.name);
    });
    $("#dlg-fav").addEventListener("click", () => {
      if (!state.activePlant) return;
      const name = state.activePlant.name;
      const ov = PlantVault.getOverlay(state.vault, name);
      state.vault = PlantVault.setOverlay(state.vault, name, { favorite: !ov.favorite });
      rebuildPlants();
      renderLibrary();
      openDialog(name);
    });

    $("#btn-open-vault").addEventListener("click", () => openVault());
    $("#btn-add-plant").addEventListener("click", () => {
      openVault();
      resetVaultForm();
      $("#vf-name").readOnly = false;
    });
    $("#vault-close").addEventListener("click", () => $("#vault-dialog").close());
    $("#vault-new").addEventListener("click", () => {
      resetVaultForm();
      $("#vf-name").readOnly = false;
      renderVaultList(null);
    });
    $("#vault-form").addEventListener("submit", saveVaultForm);
    $("#vf-image-file").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file);
        setVaultImagePreview(dataUrl);
      } catch (err) {
        const msg = err?.message || "图片处理失败";
        log(msg);
        alert(msg);
      }
    });
    $("#vf-image-url").addEventListener("change", previewVaultImageFromUrlField);
    $("#vf-image-url").addEventListener("blur", previewVaultImageFromUrlField);
    $("#vf-image-clear").addEventListener("click", () => {
      if ($("#vf-image-file")) $("#vf-image-file").value = "";
      setVaultImagePreview("");
    });
    $("#vf-spec-add").addEventListener("click", () => addSpecRow());
    $("#vf-spec-presets").addEventListener("click", fillSpecPresets);
    $("#vf-cat").addEventListener("change", () => {
      const rows = readSpecsFromEditor().map((r) => ({
        ...r,
        kind: PlantVault.specKindForCat($("#vf-cat").value)
      }));
      renderSpecsEditor(rows);
    });
    $("#vl-add-log").addEventListener("click", addLogFromForm);
    $("#vf-delete").addEventListener("click", () => {
      const name = $("#vf-name").value.trim();
      if (!name || !state.vault.customs[name]) return;
      if (!confirm(`确认删除自定义植物「${name}」？`)) return;
      state.vault = PlantVault.removeCustom(state.vault, name);
      rebuildPlants();
      renderLibrary();
      resetVaultForm();
      renderVaultList(null);
      log(`已删除自定义植物：${name}`);
    });
    $("#vault-export").addEventListener("click", () => {
      const pack = PlantVault.exportVault(state.vault);
      download(JSON.stringify(pack, null, 2), `WOO植物库_${new Date().toISOString().slice(0, 10)}.json`, "application/json");
    });
    $("#vault-import").addEventListener("click", () => $("#vault-file").click());
    $("#vault-file").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        state.vault = PlantVault.importVault(state.vault, text, "merge");
        rebuildPlants();
        renderLibrary();
        renderVaultList(null);
        log(`已导入植物库：${file.name}`);
      } catch (err) {
        alert("导入失败：" + err.message);
      }
      e.target.value = "";
    });

    let pendingImportRows = [];

    function openImportPreview(rows, fileLabel) {
      pendingImportRows = rows || [];
      const baseSet = new Set((state.basePlants || []).map((p) => p.name));
      const summary = $("#import-summary");
      const tbody = $("#import-tbody");
      const cats = {};
      rows.forEach((r) => { cats[r.cat] = (cats[r.cat] || 0) + 1; });
      const catText = Object.entries(cats).map(([k, v]) => `${k} ${v}`).join(" · ") || "无";
      summary.textContent = `${fileLabel || "文件"}：共 ${rows.length} 种｜类别分布：${catText}`;
      tbody.innerHTML = rows.map((r) => {
        const exists = baseSet.has(r.name) || !!state.vault.customs[r.name] || !!state.vault.overlays[r.name];
        const action = exists ? "合并更新" : "新增";
        const catMark = r.catInferred ? `${r.cat}（自动）` : r.cat;
        return `<tr>
          <td>${escapeHtml(r.name)}</td>
          <td>${escapeHtml(catMark)}</td>
          <td>${escapeHtml(r.habit || "")}</td>
          <td>${(r.specs || []).length}</td>
          <td>${action}</td>
        </tr>`;
      }).join("") || `<tr><td colspan="5">没有可导入的行</td></tr>`;
      $("#import-dialog").showModal();
    }

    $("#vault-import-table").addEventListener("click", () => $("#vault-table-file").click());
    $("#vault-table-file").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const matrix = await PlantImport.readFileMatrix(file);
        const rows = PlantImport.matrixToRows(matrix);
        if (!rows.length) throw new Error("表格中没有有效植物行");
        openImportPreview(rows, file.name);
      } catch (err) {
        alert("表格导入失败：" + err.message);
      }
      e.target.value = "";
    });

    $("#vault-template").addEventListener("click", () => {
      download(PlantImport.templateCSV(), "WOO植物导入模板.csv", "text/csv;charset=utf-8");
      download(PlantImport.specsTemplateCSV(), "WOO规格价导入模板.csv", "text/csv;charset=utf-8");
      log("已下载：植物导入模板 + 规格价模板");
    });

    ["#import-close", "#import-cancel"].forEach((sel) => {
      $(sel).addEventListener("click", () => $("#import-dialog").close());
    });

    $("#import-confirm").addEventListener("click", () => {
      if (!pendingImportRows.length) {
        $("#import-dialog").close();
        return;
      }
      const skip = $("#import-skip-existing").checked;
      const applyDefault = $("#import-apply-default").checked;
      const baseNames = (state.basePlants || []).map((p) => p.name);
      const result = PlantVault.importTableRows(state.vault, pendingImportRows, {
        mode: skip ? "skipExisting" : "merge",
        applyDefaultSpecs: applyDefault,
        baseNames
      });
      state.vault = result.data;
      rebuildPlants();
      renderLibrary();
      renderVaultList(null);
      pendingImportRows = [];
      $("#import-dialog").close();
      log(`批量导入完成：新增 ${result.created} · 更新 ${result.updated} · 跳过 ${result.skipped}`);
    });

    function openDefaultSpecsDialog() {
      const root = $("#default-specs-cats");
      const packs = PlantVault.DEFAULT_SPEC_PACKS;
      root.innerHTML = Object.keys(packs).map((cat) => {
        const sizes = packs[cat].map((s) => s.size).join(" / ");
        return `<label class="check"><input type="checkbox" name="def-spec-cat" value="${escapeHtml(cat)}" checked /> ${escapeHtml(cat)}（${escapeHtml(sizes)}）</label>`;
      }).join("");
      $("#default-specs-dialog").showModal();
    }

    $("#vault-default-specs").addEventListener("click", openDefaultSpecsDialog);
    ["#default-specs-close", "#default-specs-cancel"].forEach((sel) => {
      $(sel).addEventListener("click", () => $("#default-specs-dialog").close());
    });
    $("#default-specs-apply").addEventListener("click", () => {
      const cats = [...document.querySelectorAll('input[name="def-spec-cat"]:checked')].map((el) => el.value);
      if (!cats.length) {
        alert("请至少勾选一个类别");
        return;
      }
      const mode = $("#default-specs-mode").value || "emptyOnly";
      const result = PlantVault.applyDefaultSpecs(state.vault, {
        mode,
        cats,
        plants: state.plants || []
      });
      state.vault = result.data;
      rebuildPlants();
      renderLibrary();
      renderVaultList(null);
      $("#default-specs-dialog").close();
      log(`已套用默认规格档：${result.changed} 种（模式 ${mode}）`);
    });

    $("#plant-area").addEventListener("change", () => renderAnalytics());
    $("#spacing-mode").addEventListener("change", () => renderAnalytics());
    $("#scale").addEventListener("change", () => {
      const defaults = { S: 120, M: 350, L: 900 };
      const cur = Number($("#plant-area").value);
      if (Object.values(defaults).includes(cur)) {
        $("#plant-area").value = defaults[$("#scale").value];
      }
      renderAnalytics();
    });
    $("#btn-qty-apply").addEventListener("click", applyQtyToScheme);
    $("#btn-qty-from-spread").addEventListener("click", densifyFromSpread);
    $("#btn-qty-split-area").addEventListener("click", splitAreaToSpecies);
    $("#btn-qty-sync").addEventListener("click", () => generateQtyTableFromScheme(true));
    $("#link-gen-qty").addEventListener("click", (e) => {
      e.preventDefault();
      generateQtyTableFromScheme(true);
    });
  }

  async function init() {
    bind();
    renderTraitFilters();
    renderTraitCheckboxes([]);
    renderTopicTraits();
    syncRatioLabels();
    renderLayers();
    renderAnalytics();
    try {
      await loadPlants();
      renderLibrary();
      const draft = SchemeStore.loadDraft();
      if (draft?.snapshot && (draft.snapshot.layers) &&
          Object.values(draft.snapshot.layers).some((arr) => (arr || []).length)) {
        const when = String(draft.savedAt || "").replace("T", " ").slice(0, 19);
        if (confirm(`发现未保存的草稿（${when}）。是否恢复？`)) {
          applySnapshot(draft.snapshot);
          log(`已恢复草稿（${when}）。可用「保存方案」正式归档。`);
        }
      }
    } catch (err) {
      log("植物库加载失败。请用本地服务器打开本目录（不要直接双击 file://）。");
      console.error(err);
    }
  }

  init();
})();
