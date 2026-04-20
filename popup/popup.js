/** Popup 脚本 */

const $ = id => document.getElementById(id);

async function init() {
  const data = await chrome.storage.local.get(["resume", "settings"]);
  const resume = data.resume;
  const settings = data.settings || {};

  if (resume && resume.name) {
    $("resume-status").classList.add("ready");
    $("status-icon").textContent = "✅";
    $("status-text").textContent = `已配置：${resume.name} · ${resume.email || ""}`;
    $("btn-fill").disabled = false;
  } else {
    $("status-icon").textContent = "⚠️";
    $("status-text").textContent = "尚未配置简历信息，请先设置";
  }

  // 自动填写
  $("btn-fill").addEventListener("click", async () => {
    showStatus("正在填写...", "info");
    $("fill-results").classList.add("hidden");

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    try {
      const response = await chrome.tabs.sendMessage(tab.id, {
        type: "FILL_FORM",
        resume,
        useAI: settings.useAI || false,
        apiKey: settings.apiKey || ""
      });

      if (response.success) {
        showStatus(`✅ 成功填写 ${response.filledCount} 个字段，跳过 ${response.skippedCount} 个`, "success");
        renderFillResults(response.results || []);
      } else {
        showStatus(`❌ ${response.error || "填写失败"}`, "error");
      }
    } catch (e) {
      showStatus("❌ 无法连接到页面，请刷新后重试", "error");
    }
  });

  // 扫描字段
  $("btn-scan").addEventListener("click", async () => {
    showStatus("正在扫描...", "info");
    $("scan-results").classList.add("hidden");

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    try {
      const response = await chrome.tabs.sendMessage(tab.id, { type: "SCAN_FIELDS" });
      showStatus(`🔍 发现 ${response.fields.length} 个字段`, "info");
      renderScanResults(response.fields);
    } catch (e) {
      showStatus("❌ 无法扫描页面，请刷新后重试", "error");
    }
  });

  // 打开设置
  $("btn-options").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });
}

function showStatus(msg, type) {
  const bar = $("status-bar");
  bar.textContent = msg;
  bar.className = `status-bar ${type}`;
}

function renderScanResults(fields) {
  const list = $("scan-list");
  list.innerHTML = "";

  const matched = fields.filter(f => f.matched);
  const unmatched = fields.filter(f => !f.matched);

  const summary = document.createElement("div");
  summary.style.cssText = "font-size:11px;color:#888;margin-bottom:6px;";
  summary.textContent = `已匹配 ${matched.length} 个 · 未匹配 ${unmatched.length} 个`;
  list.appendChild(summary);

  for (const field of [...matched, ...unmatched]) {
    const item = document.createElement("div");
    item.className = "field-item";
    item.innerHTML = `
      <div class="field-dot ${field.matched ? "dot-matched" : "dot-unmatched"}"></div>
      <div class="field-context">${escapeHtml(field.context || "(无文本)")}</div>
      ${field.matched ? `<div class="field-key">${escapeHtml(field.matched)}</div>` : ""}
    `;
    list.appendChild(item);
  }

  $("scan-results").classList.remove("hidden");
}

function renderFillResults(results) {
  if (!results.length) return;

  const summary = $("result-summary");
  summary.textContent = `已填写字段详情 (${results.length} 项)`;

  const list = $("result-list");
  list.innerHTML = "";

  for (const r of results) {
    const item = document.createElement("div");
    item.className = "field-item";
    item.innerHTML = `
      <div class="field-dot dot-matched"></div>
      <div class="field-context">${escapeHtml(r.context)}</div>
      <div class="field-key">${escapeHtml(String(r.value).substring(0, 12))}</div>
    `;
    list.appendChild(item);
  }

  $("fill-results").classList.remove("hidden");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

init();
