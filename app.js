const root = document.querySelector("#view-root");
const dialogRoot = document.querySelector("#dialog-root");
const state = { view: "events", events: [], sources: [], inbox: [], reviews: [], watchlist: [], providers: [], selectedId: null };
const typeClass = { "公告": "type-announcement", "新闻": "type-news", "研报": "type-report", "市场传闻": "type-rumor", "传闻": "type-rumor", "其他": "" };
const relationClass = { "支持": "relation-support", "反驳": "relation-conflict", "补充": "relation-neutral", "待核实": "relation-pending", "更新": "relation-support", "否认": "relation-conflict", "更正": "relation-conflict", "过期": "relation-pending" };
const statusClass = { "进行中": "status-live", "已更新": "status-live", "已更正": "status-corrected", "已否认": "status-denied", "已过期": "status-expired", "存在冲突": "status-conflict" };

function escapeHtml(value = "") { return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function sourceWebsiteLink(url) {
  if (!url) return '<span class="missing-source-link">原始网页链接暂未提供</span>';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return '<span class="missing-source-link">原始网页链接无效</span>';
    const host = parsed.hostname.replace(/^www\./, "");
    return `<a href="${escapeHtml(parsed.href)}" target="_blank" rel="noreferrer">打开原文 · ${escapeHtml(host)} ↗</a>`;
  } catch { return '<span class="missing-source-link">原始网页链接无效</span>'; }
}
function providerLabel(value) {
  if (!value) return "";
  const names = { ifind: "iFinD", fuyao: "扶摇" };
  return String(value).split(",").map(item => names[item.trim()] || item.trim()).filter(Boolean).join("、");
}
function formatTime(value) {
  if (!value) return "未提供";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return escapeHtml(value);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? escapeHtml(value) : new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function defaultQueryRange() {
  const end = new Date();
  const start = new Date(end); start.setDate(start.getDate() - 30);
  const toDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { start: toDate(start), end: toDate(end) };
}
function statusChip(status) { return `<span class="status-chip ${statusClass[status] || ""}">${escapeHtml(status)}</span>`; }
async function api(path, options = {}) {
  const response = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || `请求失败 (${response.status})`);
  return data;
}

function setView(view) {
  state.view = view;
  if (window.location.hash !== `#${view}`) window.history.replaceState(null, "", `#${view}`);
  document.querySelectorAll(".nav-item").forEach(link => link.classList.toggle("active", link.dataset.view === view));
  renderView();
}
document.querySelectorAll("[data-view]").forEach(link => link.addEventListener("click", event => {
  event.preventDefault(); setView(link.dataset.view);
}));
// Keep the update route directly addressable for demos and reloads.
if (window.location.hash === "#inbox") state.view = "inbox";

function heading(kicker, title, subtitle, action = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
}
function banner() {
  return `<div class="demo-banner"><span class="banner-icon">!</span><div><strong>产品演示</strong><span>包含构造场景与真实来源样例；来源缺项会明确标出，结论变化需经过最终确认。</span></div><span class="banner-tag">DEMO</span></div>`;
}
function showProcessResult(result, prefix = "") {
  const notice = document.querySelector("#intake-notice");
  if (!notice) return;
  const event = state.events.find(item => item.id === result.event_id);
  const action = result.needs_review
    ? '<button class="text-button" data-open-review>查看结论建议</button>'
    : event ? `<button class="text-button" data-open-event="${escapeHtml(event.id)}">查看归并事件</button>` : "";
  notice.innerHTML = `<div class="${result.processed ? "provider-results-head" : "provider-error"}">${escapeHtml(prefix)} ${escapeHtml(result.message || "分析完成。")} ${result.needs_review ? "请确认结论建议后生效。" : ""}${action}</div>`;
  notice.querySelector("[data-open-review]")?.addEventListener("click", () => setView("reviews"));
  notice.querySelector("[data-open-event]")?.addEventListener("click", eventClick => {
    state.selectedId = eventClick.currentTarget.dataset.openEvent;
    setView("events");
  });
}
function renderView() {
  document.querySelectorAll(".nav-item[data-view]").forEach(link => link.classList.toggle("active", link.dataset.view === state.view));
  if (state.view === "events") renderEventsView();
  if (state.view === "inbox") renderInboxView();
  if (state.view === "reviews") renderReviewsView();
  if (state.view === "watchlist") renderWatchlistView();
}

function renderReviewsView() {
  const statusOptions = ["进行中", "已更新", "已更正", "已否认", "已过期", "待核实", "存在冲突"];
  const cards = state.reviews.map(review => `<article class="review-card" data-review-card="${escapeHtml(review.id)}">
    <div class="review-card-head"><div><span class="eyebrow">结论更新建议</span><h2>${escapeHtml(review.event_title)}</h2></div><span class="status-chip">当前：${escapeHtml(review.current_status)}</span></div>
    <div class="review-current"><strong>当前结论</strong><p>${escapeHtml(review.current_summary)}</p></div>
    <div class="review-proposal"><strong>系统待确认的结论</strong><div class="review-edit-grid"><label>建议状态<select data-review-status>${statusOptions.map(status => `<option ${status === review.proposed_status ? "selected" : ""}>${escapeHtml(status)}</option>`).join("")}</select></label><label class="review-summary-label">建议结论<textarea data-review-summary rows="3">${escapeHtml(review.proposed_summary)}</textarea></label></div></div>
    <div class="review-evidence"><div class="review-evidence-head"><div><span class="source-type ${typeClass[review.source_type] || ""}">${escapeHtml(review.source_type)}</span><span class="classification">${escapeHtml(review.classification)}</span><span class="weight-label">对判断的权重 ${escapeHtml(review.evidence_weight)}</span><span class="relation ${relationClass[review.relation] || ""}">${escapeHtml(review.relation)}</span></div><small>披露 ${formatTime(review.published_at)} · 抓取 ${formatTime(review.captured_at)}</small></div>
      <h3>${escapeHtml(review.source_title)}</h3><div class="source-name">原始来源：${escapeHtml(review.source_name)}</div><div class="claim-box"><strong>关键判断 · ${escapeHtml(review.evidence_weight)}</strong><span>${escapeHtml(review.claim_text)}</span></div>${review.evidence_quote ? `<blockquote>原文引用：${escapeHtml(review.evidence_quote)}</blockquote>` : ""}${review.weight_reason ? `<small class="weight-reason">权重理由：${escapeHtml(review.weight_reason)}</small>` : ""}<blockquote>${escapeHtml(review.excerpt)}</blockquote>${sourceWebsiteLink(review.original_url)}</div>
    <div class="review-actions"><button class="button button-secondary" data-reject-review="${escapeHtml(review.id)}">驳回建议</button><button class="button button-primary" data-confirm-review="${escapeHtml(review.id)}">确认并更新事件</button></div>
  </article>`).join("");
  root.innerHTML = `${heading("INTELLIGENCE / CONCLUSION REVIEW", "结论待确认", "只在系统建议改变事件状态或出现关键冲突时确认；材料细节可展开回查原文")}${banner()}
    <div class="review-notice"><strong>人工只确认结论</strong><span>确认后才会更新事件当前状态；驳回会保留材料和历史记录，不改变当前结论。</span><small>运行时 AI 已接入候选材料分析；状态更新、证据冲突或来源不足以支持状态变化时，才会生成待确认卡片。</small></div>
    <section class="review-list">${cards || '<div class="empty-state">目前没有待确认的结论变化。常规材料保留在事件时间线中。</div>'}</section>`;
  root.querySelectorAll("[data-confirm-review]").forEach(button => button.addEventListener("click", async () => {
    const card = button.closest("[data-review-card]");
    button.disabled = true;
    try {
      await api(`/api/reviews/${encodeURIComponent(button.dataset.confirmReview)}`, { method: "POST", body: JSON.stringify({ action: "confirm", proposed_status: card.querySelector("[data-review-status]").value, proposed_summary: card.querySelector("[data-review-summary]").value.trim() }) });
      await refreshData();
    } catch (error) { button.disabled = false; alert(`无法确认结论：${error.message}`); }
  }));
  root.querySelectorAll("[data-reject-review]").forEach(button => button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await api(`/api/reviews/${encodeURIComponent(button.dataset.rejectReview)}`, { method: "POST", body: JSON.stringify({ action: "reject" }) });
      await refreshData();
    } catch (error) { button.disabled = false; alert(`无法驳回建议：${error.message}`); }
  }));
}

function renderEventsView() {
  const totalSources = state.events.reduce((sum, event) => sum + (event.source_count || 0), 0);
  root.innerHTML = `${heading("INTELLIGENCE / EVENT MONITOR", "投资事件", "沿材料来源、事实变化与证据冲突跟踪事件", '<button class="button button-primary" id="update-intelligence">更新资讯</button>')}${banner()}
    <div class="stats-row">
      <div class="stat-card"><span>追踪事件</span><strong>${state.events.length}</strong><small>本地事件库</small></div>
      <div class="stat-card"><span>待核实/有冲突</span><strong>${state.events.filter(e => ["待核实", "存在冲突"].includes(e.status)).length}</strong><small>结论尚需关注</small></div>
      <div class="stat-card"><span>来源材料</span><strong>${totalSources}</strong><small>跨类型归集</small></div>
      <div class="stat-card"><span>数据状态</span><strong class="status-ok">可用</strong><small>演示事件库</small></div>
    </div>
    <div class="content-grid"><section class="panel event-panel"><div class="panel-heading"><div><h2>事件列表</h2><p>选择事件查看证据及版本变化</p></div><span class="count-pill">${state.events.length}</span></div><div class="event-list" id="event-list"></div></section><section class="panel detail-panel" id="event-detail"></section></div>
    <footer class="disclaimer">事实、观点、推测与传闻分开展示。信息梳理不构成涨跌预测或投资建议。</footer>`;
  document.querySelector("#update-intelligence").addEventListener("click", () => setView("inbox"));
  const list = document.querySelector("#event-list");
  if (!state.events.length) list.innerHTML = '<div class="empty-state">暂无事件。先录入一条来源材料，系统会为其建立事件。</div>';
  else {
    list.innerHTML = state.events.map(event => `<button class="event-card ${event.id === (state.selectedId || state.events[0].id) ? "selected" : ""}" data-event-id="${escapeHtml(event.id)}"><div class="event-card-top"><span class="category">${escapeHtml(event.category)}</span>${statusChip(event.status)}</div><strong>${escapeHtml(event.title)}</strong><span class="event-summary">${escapeHtml(event.summary)}</span><span class="event-meta"><span>${(event.entities || []).map(e => escapeHtml(e.name)).join("、") || "未关联标的"}</span><span>${event.source_count || 0} 条材料</span></span></button>`).join("");
    list.querySelectorAll("[data-event-id]").forEach(button => button.addEventListener("click", () => { state.selectedId = button.dataset.eventId; renderEventsView(); }));
    renderEventDetail(state.events.find(e => e.id === (state.selectedId || state.events[0].id)));
  }
}

function renderEventDetail(event) {
  const detail = document.querySelector("#event-detail");
  if (!event) { detail.innerHTML = '<div class="empty-state detail-loading">选择或创建一条事件以查看详情</div>'; return; }
  detail.innerHTML = '<div class="loading detail-loading">正在读取来源和版本…</div>';
  api(`/api/events/${encodeURIComponent(event.id)}`).then(data => {
    if (state.view !== "events" || data.id !== state.selectedId && state.selectedId) return;
    const sources = data.sources || [];
    const versions = data.versions || [];
    detail.innerHTML = `<div class="detail-header"><div class="detail-kicker"><span>${escapeHtml(data.category)}</span><span class="dot-sep">·</span><span>${sources.length} 条来源材料</span><span class="dot-sep">·</span><span>事件更新时间 ${formatTime(data.updated_at)}</span></div>${statusChip(data.status)}</div>
      <h2>${escapeHtml(data.title)}</h2><div class="entity-row">${(data.entities || []).map(entity => `<span class="entity-chip">${escapeHtml(entity.name)} <small>${escapeHtml(entity.ticker || "")}</small></span>`).join("") || '<span class="entity-chip">暂未关联标的</span>'}<span class="relation-note">与关注标的的关联见「关注标的」</span></div>
      <div class="current-conclusion"><div class="conclusion-label"><span class="conclusion-icon">◉</span>当前状态 · ${escapeHtml(data.status)}</div><strong>${escapeHtml(data.status === "已否认" ? "相关信息已被否认，请以原始证据为准" : data.status === "已更正" ? "原有信息已更正，查看后续版本" : data.status === "存在冲突" ? "证据存在冲突，暂不形成单一结论" : data.status === "已过期" ? "材料已过期，当前状态需要重新核实" : "根据当前材料更新，结论仍需结合证据判断")}</strong><p>${escapeHtml(data.summary)}</p></div>
      <div class="timeline-heading"><div><h3>来源证据</h3><p>事件发生、披露、抓取和材料更新时间分别记录</p></div><button class="text-button" id="add-related-source">＋ 补充材料</button></div>
      ${sources.length ? `<div class="timeline">${sources.map(source => `<article class="timeline-item"><div class="timeline-rail"><span class="timeline-dot ${typeClass[source.source_type] || ""}"></span></div><div class="source-card"><div class="source-top"><span class="source-type ${typeClass[source.source_type] || ""}">${escapeHtml(source.source_type)}</span><span class="classification">${escapeHtml(source.classification)}</span><span class="weight-label">对判断的权重 ${escapeHtml(source.evidence_weight || "未评估")}</span><span class="relation ${relationClass[source.relation] || ""}">${escapeHtml(source.relation)}</span></div><h4>${escapeHtml(source.title)}</h4><div class="source-name">原始来源：${escapeHtml(source.source_name)}${source.retrieval_provider ? ` · 检索平台：${escapeHtml(providerLabel(source.retrieval_provider))}` : source.demo_data ? " · 构造示例" : " · 人工补充"}</div>${source.claim_text ? `<div class="claim-box"><strong>对应关键判断</strong><span>${escapeHtml(source.claim_text)}</span></div>` : ""}${source.evidence_quote ? `<blockquote>原文引用：${escapeHtml(source.evidence_quote)}</blockquote>` : ""}${source.weight_reason ? `<small class="weight-reason">权重理由：${escapeHtml(source.weight_reason)}</small>` : ""}<blockquote>${escapeHtml(source.excerpt)}</blockquote><div class="source-times"><span>事件发生 ${formatTime(source.event_time)}</span><span>披露 ${formatTime(source.published_at)}</span></div><div class="source-foot"><span>抓取 ${formatTime(source.captured_at)}</span><span>材料更新 ${formatTime(source.updated_at)}</span>${sourceWebsiteLink(source.original_url)}</div></div></article>`).join("")}</div>` : '<div class="empty-state">还没有来源材料</div>'}
      <div class="timeline-heading version-heading"><div><h3>事件版本与状态变化</h3><p>新材料不会覆盖历史记录</p></div><span class="count-pill">${versions.length} 个节点</span></div>
      <div class="version-list">${versions.map(version => `<div class="version-row"><span class="version-mark"></span><div><strong>${escapeHtml(version.change_type)} → ${escapeHtml(version.status)}</strong><p>${escapeHtml(version.summary)}</p><small>${formatTime(version.created_at)}</small></div></div>`).join("")}</div>
      <div class="provenance-note"><span>ⓘ</span>构造场景已标注；真实来源样例保留原文链接与时间字段。核心结论需能回溯原文、来源和时点，缺失信息不会补造。</div>`;
    document.querySelector("#add-related-source").addEventListener("click", () => openSourceDialog(data.id));
  }).catch(error => { detail.innerHTML = `<div class="error-state"><strong>暂时无法加载事件详情</strong><span>${escapeHtml(error.message)}</span></div>`; });
}

function renderInboxView() {
  const ifindRange = defaultQueryRange();
  const defaultTicker = state.watchlist.find(item => item.ticker && item.ticker !== "000000.SZ")?.ticker || "300033.SZ";
  const watchTickers = state.watchlist.map(item => `<option value="${escapeHtml(item.ticker)}">${escapeHtml(item.name)}</option>`).join("");
  const watchNames = state.watchlist.map(item => `<option value="${escapeHtml(item.name)}"></option>`).join("");
  const providerCards = state.providers.map(provider => {
    const label = provider.state === "connected" ? "已连接" : provider.configured ? "已配置待验证" : "未连接";
    return `<span class="provider-pill"><i class="provider-dot ${provider.configured ? "ready" : "offline"}"></i>${escapeHtml(provider.name)} · ${label}</span>`;
  }).join("");
  const candidateCards = state.inbox.map(candidate => {
    const matchLines = candidate.event_candidates?.length ? candidate.event_candidates.map(match => `<div class="inbox-match"><span>可能关联：${escapeHtml(match.event.title)} · ${escapeHtml(match.reasons.join("；"))}</span><button class="text-button" data-review-candidate="${escapeHtml(candidate.id)}" data-event-id="${escapeHtml(match.event.id)}">核对此事件</button></div>`).join("") : '<div class="inbox-match no-match">暂未找到明显事件候选，核对后可手动选择或新建事件。</div>';
    const related = candidate.related_candidates?.length ? `<div class="cross-source-hint">跨来源相似材料：${candidate.related_candidates.map(item => `${escapeHtml(item.provider === "fuyao" ? "扶摇" : "iFinD")}《${escapeHtml(item.title)}》（主题词：${escapeHtml(item.shared_terms.join("、"))}）`).join("；")}。请并列核对，系统不会把相似内容自动去重。</div>` : "";
    const original = candidate.original_url ? `<a href="${escapeHtml(candidate.original_url)}" target="_blank" rel="noreferrer">打开原文 ↗</a>` : '<span class="missing-source-link">原文链接未返回</span>';
    return `<article class="inbox-card"><div class="inbox-card-top"><span class="source-type ${typeClass[candidate.source_type] || ""}">${escapeHtml(candidate.source_type)}</span><span class="inbox-provider">检索平台：${escapeHtml(candidate.provider === "fuyao" ? "扶摇" : "iFinD")}</span><span class="inbox-time">抓取 ${formatTime(candidate.captured_at)}</span></div><h3>${escapeHtml(candidate.title || "未返回标题")}</h3><div class="inbox-publisher">原始发布方：${escapeHtml(candidate.source_name)}${candidate.ticker ? ` · 标的 ${escapeHtml(candidate.ticker)}` : ""} · 披露 ${formatTime(candidate.published_at)}</div><p class="inbox-excerpt">${escapeHtml(candidate.excerpt || "未返回内容片段")}</p><div class="inbox-source-link">${original}</div>${related}<div class="inbox-matches">${matchLines}</div><div class="inbox-actions"><button class="button button-primary" data-process-candidate="${escapeHtml(candidate.id)}">AI 识别并归档</button><button class="text-button" data-review-candidate="${escapeHtml(candidate.id)}">手动修正</button><button class="text-button danger" data-dismiss-candidate="${escapeHtml(candidate.id)}">忽略材料</button></div></article>`;
  }).join("");
  root.innerHTML = `${heading("INTELLIGENCE / SOURCE UPDATE", "更新事件资讯", "发起一次来源查询；系统自动识别材料、匹配已有事件并归档，只有可能改变当前结论时才需要你确认")}${banner()}
    <section class="inbox-tools"><div class="provider-pills">${providerCards}</div><div class="intake-queries"><form class="provider-query" id="fuyao-query"><div><strong>扶摇 · 个股新闻</strong><span>按关注标的代码获取相关新闻并自动归入事件。</span></div><input name="thscode" list="watch-tickers" value="${escapeHtml(defaultTicker)}" aria-label="证券代码" placeholder="300033.SZ"/><datalist id="watch-tickers">${watchTickers}</datalist><button class="button button-secondary" type="submit" ${state.providers.find(p => p.id === "fuyao")?.configured ? "" : "title=请先配置扶摇APIKey"}>更新</button></form>
      <form class="provider-query ifind-query" id="ifind-query"><div><strong>iFinD · 新闻或公告</strong><span>系统会识别材料类型、匹配事件并保留原文链接和时间。</span></div><select name="tool" aria-label="材料类型"><option value="search_news">新闻资讯</option><option value="search_notice">上市公司公告</option></select><input class="ifind-query-text" name="query" list="watch-names" required maxlength="500" aria-label="检索内容" placeholder="关注标的名称 + 事件关键词"/><datalist id="watch-names">${watchNames}</datalist><label>开始日期<input name="time_start" type="date" required value="${ifindRange.start}"/></label><label>结束日期<input name="time_end" type="date" required value="${ifindRange.end}"/></label><label>条数<input name="size" type="number" min="1" max="20" value="5" required/></label><button class="button button-secondary" type="submit" ${state.providers.find(p => p.id === "ifind")?.configured ? "" : "title=请先配置iFinD官方Skill"}>更新</button></form></div><div id="intake-notice"></div></section>
    <details class="panel inbox-panel internal-queue"><summary><span><strong>系统处理队列</strong><small>无需逐条研判；用于查看暂未自动归档的候选材料</small></span><span class="count-pill">${state.inbox.length} 条</span></summary><div class="internal-queue-list">${candidateCards || '<div class="empty-state">当前没有待处理候选。</div>'}</div></details>`;
  async function processOneNewCandidate(items, notice, baseText) {
    const candidate = items.find(item => item.status === "待研判");
    if (!candidate || !state.providers.find(provider => provider.id === "bailian")?.configured) {
      notice.innerHTML = `<div class="provider-results-head">${escapeHtml(baseText)} 尚无可自动处理的新候选或百炼未配置，材料保留在内部队列。</div>`;
      return;
    }
    notice.innerHTML = `<div class="provider-message">${escapeHtml(baseText)} 正在自动分析 1 条新材料；其余候选留在内部队列。</div>`;
    try {
      const result = await api("/api/ai/process", { method: "POST", body: JSON.stringify({ candidate_id: candidate.id }) });
      await refreshData();
      showProcessResult(result, baseText);
    } catch (error) {
      notice.innerHTML = `<div class="provider-error">${escapeHtml(baseText)}已获取，但自动分析失败：${escapeHtml(error.message)}。材料留在内部队列，事件状态未改变。</div>`;
    }
  }
  document.querySelector("#ifind-query").addEventListener("submit", async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    form.size = Number(form.size);
    const results = document.querySelector("#intake-notice");
    results.innerHTML = '<div class="provider-message">正在查询 iFinD…</div>';
    try {
      const data = await api("/api/providers/ifind/search", { method: "POST", body: JSON.stringify(form) });
      const items = data.items || [];
      const notice = document.querySelector("#intake-notice");
      const pending = items.filter(item => item.status === "待研判").length;
      await processOneNewCandidate(items, notice, `查询完成，${items.length} 条候选中 ${pending} 条待处理。`);
      if (data.provider_note) { const current = document.querySelector("#intake-notice"); if (current) current.innerHTML += `<div class="provider-results-head">${escapeHtml(data.provider_note)}</div>`; }
    } catch (error) { results.innerHTML = `<div class="provider-error">iFinD 查询失败：${escapeHtml(error.message)}</div>`; }
  });
  document.querySelector("#fuyao-query").addEventListener("submit", async event => {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("thscode");
    const results = document.querySelector("#intake-notice");
    results.innerHTML = '<div class="provider-message">正在查询扶摇…</div>';
    try {
      const data = await api(`/api/providers/fuyao/news?thscode=${encodeURIComponent(code)}&offset=first&size=20`);
      const items = data.items || [];
      const notice = document.querySelector("#intake-notice");
      const pending = items.filter(item => item.status === "待研判").length;
      await processOneNewCandidate(items, notice, `查询完成，${items.length} 条候选中 ${pending} 条待处理。`);
    } catch (error) { results.innerHTML = `<div class="provider-error">扶摇调用失败：${escapeHtml(error.message)}</div>`; }
  });
  root.querySelectorAll("[data-review-candidate]").forEach(button => button.addEventListener("click", () => {
    const candidate = state.inbox.find(item => item.id === button.dataset.reviewCandidate);
    if (!candidate) return;
    openSourceDialog(button.dataset.eventId || "", { candidate_id: candidate.id, retrieval_provider: candidate.provider,
      source_name: candidate.source_name, source_type: candidate.source_type, title: candidate.title,
      original_url: candidate.original_url || "", published_at: candidate.published_at || "", excerpt: candidate.excerpt,
      ticker: candidate.ticker || "", entity_name: candidate.entity_name || "",
      classification: "待分类", relation: "待核实", evidence_weight: "未评估", demo_data: false });
  }));
  root.querySelectorAll("[data-process-candidate]").forEach(button => button.addEventListener("click", async () => {
    const candidateId = button.dataset.processCandidate;
    const notice = document.querySelector("#intake-notice");
    button.disabled = true;
    button.textContent = "AI 正在分析…";
    if (notice) notice.innerHTML = '<div class="provider-message">系统正在核对原文、识别关键陈述并匹配现有事件；状态结论不会自动改写。</div>';
    try {
      const result = await api("/api/ai/process", { method: "POST", body: JSON.stringify({ candidate_id: candidateId }) });
      await refreshData();
      showProcessResult(result);
    } catch (error) {
      if (notice) notice.innerHTML = `<div class="provider-error">AI 处理未完成：${escapeHtml(error.message)}。候选保留在内部队列，事件结论未改变。</div>`;
      button.disabled = false;
      button.textContent = "AI 识别并归档";
    }
  }));
  root.querySelectorAll("[data-dismiss-candidate]").forEach(button => button.addEventListener("click", async () => {
    try { await api("/api/inbox/dismiss", { method: "POST", body: JSON.stringify({ candidate_id: button.dataset.dismissCandidate }) }); await refreshData(); }
    catch (error) { alert(`无法移出候选：${error.message}`); }
  }));
}

function renderWatchlistView() {
  root.innerHTML = `${heading("INTELLIGENCE / WATCHLIST", "关注标的", "查看关注对象关联的事件，不生成涨跌预测或买卖建议", '<button class="button button-primary" id="add-watch">＋ 添加标的</button>')}${banner()}
    <section class="panel table-panel"><div class="panel-heading"><div><h2>关注对象及关联事件</h2><p>事件与标的通过实体名称和证券代码关联</p></div><span class="count-pill">${state.watchlist.length} 个标的</span></div>
      ${state.watchlist.length ? `<div class="watch-grid">${state.watchlist.map(item => `<article class="watch-card"><div class="watch-head"><div><span class="watch-symbol">${escapeHtml(item.ticker)}</span><h3>${escapeHtml(item.name)}</h3></div><button class="text-button danger" data-unwatch="${escapeHtml(item.ticker)}">取消关注</button></div><div class="watch-events"><div class="watch-subhead">关联事件 <span>${item.events.length}</span></div>${item.events.length ? item.events.map(event => `<button class="watch-event" data-event-id="${escapeHtml(event.id)}"><span>${escapeHtml(event.title)}</span>${statusChip(event.status)}</button>`).join("") : '<div class="empty-state">目前没有关联事件</div>'}</div></article>`).join("")}</div>` : '<div class="empty-state">还没有关注标的，点击「添加标的」开始。</div>'}</section>
      <div class="workflow-hint"><strong>关联说明</strong><span>页面只展示材料与关注标的之间的实体关联。行情和财务数据接入后才补充字段、时间与统计口径。</span></div>`;
  document.querySelector("#add-watch").addEventListener("click", openWatchDialog);
  root.querySelectorAll("[data-unwatch]").forEach(button => button.addEventListener("click", async () => {
    try { await api(`/api/watchlist/${encodeURIComponent(button.dataset.unwatch)}`, { method: "DELETE" }); await refreshData(); }
    catch (error) { alert(`操作失败：${error.message}`); }
  }));
  root.querySelectorAll("[data-event-id]").forEach(button => button.addEventListener("click", () => { state.selectedId = button.dataset.eventId; setView("events"); }));
}

function openSourceDialog(eventId = "", seed = null) {
  const choices = state.events.map(event => `<option value="${escapeHtml(event.id)}" ${event.id === eventId ? "selected" : ""}>${escapeHtml(event.title)}</option>`).join("");
  dialogRoot.innerHTML = `<dialog class="form-dialog"><form id="source-form" method="dialog"><input type="hidden" name="candidate_id"/><input type="hidden" name="retrieval_provider"/><div class="dialog-head"><div><div class="eyebrow">SOURCE REVIEW</div><h2>${seed?.candidate_id ? "核对候选材料" : "手动补充证据"}</h2><p>${seed?.candidate_id ? "核对原文与事件归属后再保存；原始候选会保留检索平台和抓取时间。" : "仅用于补充暂未从接入平台获取的材料。"}</p></div><button type="button" class="close-dialog" aria-label="关闭">×</button></div>
    <div class="form-grid"><label>关联方式<select name="target_mode" id="target-mode"><option value="existing" ${state.events.length ? "" : "selected"}>关联已有事件</option><option value="new" ${state.events.length ? "" : "selected"}>新建事件</option></select></label><label id="event-picker">选择事件<select name="event_id"><option value="" disabled ${eventId ? "" : "selected"}>请确认事件归属</option>${choices}</select></label>
    <label class="new-event-field">事件标题<input name="event_title" placeholder="例如：公司披露资产重组进展" /></label><label class="new-event-field">事件类型<input name="category" placeholder="例如：并购重组" value="其他" /></label>
    <label>匹配线索：主体名称<input name="entity_name" placeholder="例如：公司或交易对手名称" /><small class="field-help">仅用于找候选事件；关联已有事件时不会修改其标的。</small></label><label>匹配线索：证券代码<input name="ticker" placeholder="例如：000000.SZ" /></label>
    <label>来源机构/名称<input name="source_name" required placeholder="公告发布机构或媒体名称" /></label><label>材料类型<select name="source_type"><option>公告</option><option>新闻</option><option>研报</option><option>市场传闻</option><option>其他</option></select></label>
    <label>材料标题<input name="title" required /></label><label>内容分类<select name="classification"><option>事实</option><option>观点</option><option>推测</option><option>传闻</option><option>待分类</option></select></label>
    <label>证据权重<select name="evidence_weight"><option>未评估</option><option>强</option><option>中</option><option>弱</option><option>不足</option></select><small class="field-help">权重针对下方的关键判断；未评估不是第五档权重。</small></label><label>材料关系<select name="relation"><option>支持</option><option>反驳</option><option>补充</option><option>待核实</option><option>更新</option><option>否认</option><option>更正</option><option>过期</option></select><small class="field-help">材料关系描述它与关键判断的关系，不会单独改写事件状态。</small></label>
    <label class="full-field">对应的关键判断<input name="claim_text" required placeholder="例如：交易已完成股权交割" /><small class="field-help">只填写影响事件进展的关键判断；权重评估的是这条材料对该判断的支持程度。</small></label>
    <label>原文链接（可选）<input name="original_url" type="url" placeholder="https://…" /></label>
    <label>事件发生时间<input name="event_time" type="datetime-local" /></label><label>披露时间（保留来源精度）<input name="published_at" type="text" placeholder="YYYY-MM-DD 或 YYYY-MM-DDTHH:mm" /></label><label>材料更新时间<input name="source_updated_at" type="datetime-local" /></label>
    <label class="full-field">原文摘录 / 证据摘要<textarea name="excerpt" required rows="4" placeholder="粘贴可供核对的原始内容片段。不要将观点或传闻表述为已确认事实。"></textarea></label>
    <label class="full-field">对当前事件的处理<select name="state_action" id="state-action"><option value="timeline">仅加入证据时间线（默认）</option><option value="update">确认并更新当前结论</option><option value="conflict">确认关键判断存在冲突</option></select><small class="field-help">只有权重为“强”的材料可用于确认状态更新或冲突；更正、否认、过期关系本身不会自动改变结论。</small></label>
    <label class="state-update-field">更新后的状态<select name="state_status"><option value="">选择状态</option><option>进行中</option><option>已更新</option><option>已更正</option><option>已否认</option><option>已过期</option><option>待核实</option></select></label>
    <label class="full-field state-update-field">更新后的当前结论<textarea name="state_summary" rows="3" placeholder="只写本条强证据直接支持的状态变化，并保留尚未确认的部分"></textarea></label>
    <div class="full-field match-panel"><div class="match-panel-head"><strong>可能关联的事件</strong><span>按代码、主体和主题词给出规则候选；不会自动合并</span></div><div id="event-match-results" class="match-results">填写标题、内容或主体线索后，系统会列出可能对应的事件。</div></div>
    <div class="full-field demo-checkbox"><label><input type="checkbox" name="demo_data" /> 标记为构造示例材料</label><small>仅对虚构演示材料勾选；真实或平台检索材料默认不标记为构造数据。</small></div></div>
    <div class="dialog-error" id="form-error" role="alert"></div><div class="dialog-actions"><button type="button" class="button button-secondary" id="cancel-source">取消</button><button class="button button-primary" type="submit">保存材料并更新时间线</button></div></form></dialog>`;
  const dialog = dialogRoot.querySelector("dialog");
  const mode = dialog.querySelector("#target-mode");
  const stateAction = dialog.querySelector("#state-action");
  const syncStateAction = () => dialog.querySelectorAll(".state-update-field").forEach(el => el.classList.toggle("visible", stateAction.value === "update"));
  stateAction.addEventListener("change", syncStateAction); syncStateAction();
  const syncMode = () => { const isNew = mode.value === "new"; dialog.querySelector("#event-picker").classList.toggle("hidden", isNew); dialog.querySelectorAll(".new-event-field").forEach(el => el.classList.toggle("visible", isNew)); };
  mode.addEventListener("change", syncMode); syncMode();
  if (eventId && dialog.querySelector('[name="event_id"]')) dialog.querySelector('[name="event_id"]').value = eventId;
  if (seed) Object.entries(seed).forEach(([key, value]) => { const field = dialog.querySelector(`[name="${key}"]`); if (field && value != null) { if (field.type === "checkbox") field.checked = Boolean(value); else field.value = value; } });
  const matchResults = dialog.querySelector("#event-match-results");
  let matchTimer = null; let matchRequestId = 0;
  const findMatches = () => {
    clearTimeout(matchTimer);
    const clue = {
      title: dialog.querySelector('[name="title"]').value.trim(),
      excerpt: dialog.querySelector('[name="excerpt"]').value.trim(),
      entity_name: dialog.querySelector('[name="entity_name"]').value.trim(),
      ticker: dialog.querySelector('[name="ticker"]').value.trim(),
      category: mode.value === "new" ? dialog.querySelector('[name="category"]').value.trim() : "",
    };
    const hasEnough = clue.ticker.length >= 4 || clue.entity_name.length >= 2 || clue.title.length >= 3 || clue.excerpt.length >= 20;
    if (!hasEnough) { matchResults.innerHTML = "填写标题、内容或主体线索后，系统会列出可能对应的事件。"; return; }
    matchResults.innerHTML = '<span class="match-loading">正在识别可能关联的事件…</span>';
    const requestId = ++matchRequestId;
    matchTimer = setTimeout(async () => {
      try {
        const data = await api("/api/events/match", { method: "POST", body: JSON.stringify(clue) });
        if (requestId !== matchRequestId) return;
        const candidates = data.items || [];
        if (!candidates.length) {
          matchResults.innerHTML = '<div class="match-empty">当前没有足够线索找到明显候选。请仍检查已有事件列表，或选择新建事件。</div>';
          return;
        }
        matchResults.innerHTML = `${candidates.map(candidate => `<article class="match-candidate"><div><strong>${escapeHtml(candidate.event.title)}</strong><span class="match-status">${escapeHtml(candidate.event.status)}${candidate.event.demo_data ? " · 构造示例" : ""}</span><p>${escapeHtml(candidate.reasons.join("；"))}</p><small>已有材料：${candidate.related_sources.length ? candidate.related_sources.map(item => `${item.source_type}《${item.title}》`).map(escapeHtml).join("、") : "暂无"}</small></div><button type="button" class="text-button" data-match-event="${escapeHtml(candidate.event.id)}">选择关联</button></article>`).join("")}<small class="match-disclaimer">候选依据是可解释的规则线索，不是自动判定；保存前由你确认事件归属。</small>`;
        matchResults.querySelectorAll("[data-match-event]").forEach(button => button.addEventListener("click", () => {
          mode.value = "existing"; syncMode();
          dialog.querySelector('[name="event_id"]').value = button.dataset.matchEvent;
          const chosen = candidates.find(candidate => candidate.event.id === button.dataset.matchEvent);
          matchResults.insertAdjacentHTML("afterbegin", `<div class="match-selected">已选择关联：${escapeHtml(chosen?.event.title || "事件")}。点击“保存材料并更新时间线”后才会合并进入事件。</div>`);
        }));
      } catch (error) {
        if (requestId === matchRequestId) matchResults.innerHTML = `<div class="match-empty">事件候选暂时无法加载：${escapeHtml(error.message)}。可手动选择已有事件或新建。</div>`;
      }
    }, 300);
  };
  ["title", "excerpt", "entity_name", "ticker", "category"].forEach(name => dialog.querySelector(`[name="${name}"]`)?.addEventListener("input", () => {
    if (name === "title" && mode.value === "new") {
      const eventTitle = dialog.querySelector('[name="event_title"]');
      if (!eventTitle.value.trim()) eventTitle.value = dialog.querySelector('[name="title"]').value;
    }
    findMatches();
  }));
  mode.addEventListener("change", findMatches);
  if (seed) findMatches();
  dialog.querySelector(".close-dialog").addEventListener("click", () => dialog.close());
  dialog.querySelector("#cancel-source").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { dialogRoot.innerHTML = ""; });
  dialog.querySelector("form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget); const payload = Object.fromEntries(form.entries()); payload.demo_data = form.has("demo_data");
    payload.create_event = payload.target_mode === "new"; delete payload.target_mode;
    if (!payload.create_event && !payload.event_id) { dialog.querySelector("#form-error").textContent = "请选择系统建议的事件、手动选择已有事件，或切换为新建事件。"; return; }
    for (const key of ["event_time", "source_updated_at"]) if (payload[key]) payload[key] = new Date(payload[key]).toISOString();
    const submit = dialog.querySelector('[type="submit"]'); submit.disabled = true; submit.textContent = "保存中…";
    try { const result = await api("/api/sources", { method: "POST", body: JSON.stringify(payload) }); state.selectedId = result.event_id; dialog.close(); await refreshData(); setView("events"); }
    catch (error) { dialog.querySelector("#form-error").textContent = error.message; submit.disabled = false; submit.textContent = "保存材料并更新时间线"; }
  });
  dialog.showModal();
}

function openWatchDialog() {
  dialogRoot.innerHTML = `<dialog class="form-dialog compact-dialog"><form id="watch-form"><div class="dialog-head"><div><div class="eyebrow">WATCHLIST</div><h2>添加关注标的</h2><p>仅保存名称与代码，用于关联事件。</p></div><button type="button" class="close-dialog">×</button></div><div class="form-grid"><label>标的名称<input name="name" required placeholder="例如：示例科技" /></label><label>证券代码<input name="ticker" required placeholder="例如：000000.SZ" /></label></div><div class="dialog-error" id="form-error"></div><div class="dialog-actions"><button type="button" class="button button-secondary" id="cancel-watch">取消</button><button type="submit" class="button button-primary">保存关注</button></div></form></dialog>`;
  const dialog = dialogRoot.querySelector("dialog");
  dialog.querySelector(".close-dialog").addEventListener("click", () => dialog.close());
  dialog.querySelector("#cancel-watch").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { dialogRoot.innerHTML = ""; });
  dialog.querySelector("form").addEventListener("submit", async event => {
    event.preventDefault(); const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    try { await api("/api/watchlist", { method: "POST", body: JSON.stringify(payload) }); dialog.close(); await refreshData(); }
    catch (error) { dialog.querySelector("#form-error").textContent = error.message; }
  });
  dialog.showModal();
}

async function refreshData() {
  const [events, sources, inbox, reviews, watchlist, providers] = await Promise.all([api("/api/events"), api("/api/sources"), api("/api/inbox"), api("/api/reviews"), api("/api/watchlist"), api("/api/providers/status")]);
  state.events = events.items.map(event => ({ ...event, source_count: 0 }));
  state.sources = sources.items; state.inbox = inbox.items || []; state.reviews = reviews.items || []; state.watchlist = watchlist.items;
  state.providers = providers.providers || [];
  const counts = new Map(); for (const source of state.sources) counts.set(source.event_id, (counts.get(source.event_id) || 0) + 1);
  state.events.forEach(event => event.source_count = counts.get(event.id) || 0);
  if (!state.selectedId || !state.events.some(e => e.id === state.selectedId)) state.selectedId = state.events[0]?.id || null;
  renderView();
}

async function init() {
  try { await api("/api/health"); await refreshData(); }
  catch (error) { root.innerHTML = `<div class="error-state"><strong>服务暂不可用</strong><span>${escapeHtml(error.message)}。请确认已启动本地服务。</span></div>`; }
}
init();
