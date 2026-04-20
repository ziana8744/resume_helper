/**
 * Options 页面脚本
 * 三种模式：① 粘贴文字（免费）② DeepSeek ③ Claude
 */

// ──────────────────────────────────────────────
//  Tab 切换
// ──────────────────────────────────────────────
document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
    document.getElementById("bottom-bar").style.display =
      tab.dataset.tab === "upload" ? "none" : "flex";
  });
});

// ──────────────────────────────────────────────
//  模式切换
// ──────────────────────────────────────────────
function selectMode(mode) {
  document.getElementById("mode-selector").classList.add("hidden");
  document.getElementById("upload-tips").classList.add("hidden");
  document.getElementById("existing-resume").classList.add("hidden");
  document.querySelectorAll(".mode-panel").forEach(p => p.classList.add("hidden"));
  document.getElementById(`panel-${mode}`).classList.remove("hidden");
}

function backToModeSelect() {
  document.querySelectorAll(".mode-panel").forEach(p => p.classList.add("hidden"));
  document.getElementById("parse-progress").classList.add("hidden");
  document.getElementById("parse-result").classList.add("hidden");
  document.getElementById("mode-selector").classList.remove("hidden");
  document.getElementById("upload-tips").classList.remove("hidden");
  // 如果有已存简历就显示
  chrome.storage.local.get("resume", d => {
    if (d.resume?.name) showExistingResume(d.resume);
  });
}

// ──────────────────────────────────────────────
//  初始化
// ──────────────────────────────────────────────
async function init() {
  const data = await chrome.storage.local.get(["resume", "settings"]);
  const resume = data.resume;
  const settings = data.settings || {};

  fillFormFromObject(resume || {}, "");
  fillFormFromObject(settings, "settings.");

  if (resume?.name) showExistingResume(resume);
  if (settings.apiKey) {
    // 预填 Key 到对应输入框
    if (settings.apiType === "deepseek") {
      document.getElementById("deepseek-api-key").value = settings.apiKey;
    } else {
      document.getElementById("claude-api-key").value = settings.apiKey;
    }
  }
  if (settings.useAI) document.getElementById("use-ai").checked = true;
  document.getElementById("bottom-bar").style.display = "none";
}

// ──────────────────────────────────────────────
//  模式1：粘贴文字（免费规则解析）
// ──────────────────────────────────────────────
document.getElementById("btn-parse-free").addEventListener("click", async () => {
  const text = document.getElementById("resume-text-input").value.trim();
  if (!text || text.length < 20) {
    showToast("❌ 请先粘贴简历文字内容", "error");
    return;
  }

  showProgress("正在识别简历信息...");

  // 发给 background 做规则解析
  const response = await chrome.runtime.sendMessage({
    type: "PARSE_TEXT_FREE",
    payload: { text }
  });

  hideProgress();

  if (response.error) {
    showToast("❌ " + response.error, "error");
    return;
  }

  showParseResult(response.resume, "检查以下识别结果，不准确的字段可手动在「基本信息」等标签页修改");
});

// ──────────────────────────────────────────────
//  模式2：DeepSeek API
// ──────────────────────────────────────────────
document.getElementById("btn-save-deepseek-key").addEventListener("click", async () => {
  await saveApiKey("deepseek", document.getElementById("deepseek-api-key").value.trim());
});

setupDropZone("drop-zone-ds", "file-input-ds", [".docx"], async (file) => {
  const apiKey = await getApiKey("deepseek");
  if (!apiKey) {
    showToast("❌ 请先填写并保存 DeepSeek API Key", "error");
    return;
  }

  showProgress("正在读取 Word 文件...");
  try {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = result.value;
    if (!text?.trim()) throw new Error("Word 文件内容为空");

    setProgressText("DeepSeek AI 正在解析简历（约5-15秒）...");
    const settings = await getSettings();
    const response = await chrome.runtime.sendMessage({
      type: "PARSE_RESUME_WITH_AI",
      payload: { text, apiKey, apiType: "deepseek", model: "deepseek-chat" }
    });

    hideProgress();
    if (response.error) throw new Error(response.error);
    showParseResult(response.resume);
  } catch (e) {
    hideProgress();
    showToast("❌ " + e.message, "error");
  }
});

// ──────────────────────────────────────────────
//  模式3：Claude API
// ──────────────────────────────────────────────
document.getElementById("btn-save-claude-key").addEventListener("click", async () => {
  await saveApiKey("claude", document.getElementById("claude-api-key").value.trim());
});

setupDropZone("drop-zone-claude", "file-input-claude", [".docx", ".pdf"], async (file) => {
  const apiKey = await getApiKey("claude");
  if (!apiKey) {
    showToast("❌ 请先填写并保存 Claude API Key", "error");
    return;
  }

  const ext = file.name.split(".").pop().toLowerCase();
  const settings = await getSettings();
  const model = settings.model || "claude-sonnet-4-6";

  showProgress("正在读取文件...");
  try {
    let response;
    if (ext === "pdf") {
      setProgressText("Claude AI 正在读取 PDF（约10-20秒）...");
      const base64 = await fileToBase64(file);
      response = await chrome.runtime.sendMessage({
        type: "PARSE_PDF_WITH_AI",
        payload: { base64, apiKey, model }
      });
    } else {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      const text = result.value;
      if (!text?.trim()) throw new Error("Word 文件内容为空");
      setProgressText("Claude AI 正在解析简历（约10-20秒）...");
      response = await chrome.runtime.sendMessage({
        type: "PARSE_RESUME_WITH_AI",
        payload: { text, apiKey, apiType: "claude", model }
      });
    }

    hideProgress();
    if (response.error) throw new Error(response.error);
    showParseResult(response.resume);
  } catch (e) {
    hideProgress();
    showToast("❌ " + e.message, "error");
  }
});

// ──────────────────────────────────────────────
//  拖拽上传区通用设置
// ──────────────────────────────────────────────
function setupDropZone(dropZoneId, inputId, acceptExts, onFile) {
  const zone = document.getElementById(dropZoneId);
  const input = document.getElementById(inputId);

  zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("drag-over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", e => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    const file = e.dataTransfer.files[0];
    if (file && isAccepted(file, acceptExts)) onFile(file);
    else showToast("❌ 文件格式不支持", "error");
  });
  zone.addEventListener("click", e => { if (e.target.tagName !== "BUTTON") input.click(); });
  input.addEventListener("change", e => {
    const file = e.target.files[0];
    if (file) onFile(file);
    e.target.value = "";
  });
}

function isAccepted(file, exts) {
  return exts.some(ext => file.name.toLowerCase().endsWith(ext));
}

// ──────────────────────────────────────────────
//  解析结果展示 & 保存
// ──────────────────────────────────────────────
let pendingResume = null;

function showParseResult(resume, extraMsg) {
  pendingResume = resume;

  const previewEl = document.getElementById("result-preview");
  previewEl.innerHTML = "";

  if (extraMsg) {
    const msg = document.createElement("div");
    msg.style.cssText = "font-size:12px;color:#666;margin-bottom:10px;padding:8px;background:#fffbeb;border-radius:6px;";
    msg.textContent = "💡 " + extraMsg;
    previewEl.appendChild(msg);
  }

  const fields = [
    ["姓名", resume.name], ["性别", resume.gender], ["出生日期", resume.birthday],
    ["手机号", resume.phone], ["邮箱", resume.email],
    ["学历", resume.education?.degree], ["毕业院校", resume.education?.school],
    ["专业", resume.education?.major], ["毕业时间", resume.education?.graduationDate],
    ["工作年限", resume.workExperience?.years],
    ["当前公司", resume.workExperience?.currentCompany],
    ["当前职位", resume.workExperience?.currentPosition],
    ["期望职位", resume.jobIntention?.position],
    ["期望薪资", resume.jobIntention?.salary],
    ["期望城市", resume.jobIntention?.city],
    ["专业技能", resume.skills ? resume.skills.substring(0, 60) + "…" : ""],
    ["自我介绍", resume.selfIntro ? resume.selfIntro.substring(0, 80) + "…" : ""],
  ];

  let filledCount = 0;
  for (const [label, value] of fields) {
    if (!value) continue;
    filledCount++;
    const item = document.createElement("div");
    item.className = "preview-item";
    item.innerHTML = `<span class="preview-label">${label}</span><span class="preview-value">${escapeHtml(String(value))}</span>`;
    previewEl.appendChild(item);
  }

  if (filledCount === 0) {
    previewEl.innerHTML = `<div style="color:#e53935;text-align:center;padding:20px">未能识别到简历信息，建议改用「DeepSeek/Claude AI 解析」模式</div>`;
  }

  // 隐藏所有面板，显示结果
  document.querySelectorAll(".mode-panel").forEach(p => p.classList.add("hidden"));
  document.getElementById("parse-result").classList.remove("hidden");
  document.getElementById("mode-selector").classList.add("hidden");
}

document.getElementById("btn-confirm-resume").addEventListener("click", async () => {
  if (!pendingResume) return;
  await chrome.storage.local.set({ resume: pendingResume });
  fillFormFromObject(pendingResume, "");

  document.getElementById("parse-result").classList.add("hidden");
  showExistingResume(pendingResume);
  document.getElementById("mode-selector").classList.remove("hidden");
  document.getElementById("upload-tips").classList.remove("hidden");

  showToast("✅ 简历已保存！打开任意招聘网站，点击右下角 📝 按钮即可一键填写", "success");
  pendingResume = null;
});

document.getElementById("btn-re-upload").addEventListener("click", () => {
  document.getElementById("parse-result").classList.add("hidden");
  backToModeSelect();
  pendingResume = null;
});

// ──────────────────────────────────────────────
//  已有简历显示
// ──────────────────────────────────────────────
function showExistingResume(resume) {
  const el = document.getElementById("existing-resume");
  document.getElementById("existing-name").textContent =
    `👤 ${resume.name || "未知"} · ${resume.education?.degree || ""} · ${resume.education?.school || ""}`;
  document.getElementById("existing-detail").textContent =
    `${resume.phone || ""} · ${resume.email || ""} · 期望：${resume.jobIntention?.position || "未填写"}`;
  el.classList.remove("hidden");
}

document.getElementById("btn-update-resume").addEventListener("click", () => {
  document.getElementById("existing-resume").classList.add("hidden");
});

// ──────────────────────────────────────────────
//  手动保存表单
// ──────────────────────────────────────────────
document.getElementById("btn-save").addEventListener("click", async () => {
  const form = document.getElementById("resume-form");
  const resume = {}, settings = {};

  form.querySelectorAll("[name]").forEach(el => {
    const name = el.name;
    const value = el.type === "checkbox" ? el.checked : el.value.trim();
    if (!value && value !== false) return;
    if (name.startsWith("settings.")) settings[name.replace("settings.", "")] = value;
    else setNestedValue(resume, name, value);
  });

  await chrome.storage.local.set({ resume, settings });
  showToast("✅ 设置已保存！", "success");
  if (resume.name) showExistingResume(resume);
});

// ──────────────────────────────────────────────
//  导出 / 导入 / 清空
// ──────────────────────────────────────────────
document.getElementById("btn-export").addEventListener("click", async () => {
  const data = await chrome.storage.local.get(["resume", "settings"]);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `resume-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("btn-import").addEventListener("click", () => {
  document.getElementById("import-file").click();
});

document.getElementById("import-file").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.resume) {
      await chrome.storage.local.set({ resume: data.resume, settings: data.settings || {} });
      await init();
      showToast("✅ 导入成功！", "success");
    } else {
      showToast("❌ 文件格式不正确", "error");
    }
  } catch (e) {
    showToast("❌ 导入失败：" + e.message, "error");
  }
  e.target.value = "";
});

document.getElementById("btn-clear").addEventListener("click", async () => {
  if (!confirm("确定清空所有数据吗？")) return;
  await chrome.storage.local.clear();
  document.getElementById("resume-form").reset();
  document.getElementById("existing-resume").classList.add("hidden");
  showToast("✅ 已清空", "success");
});

// ──────────────────────────────────────────────
//  工具函数
// ──────────────────────────────────────────────
async function saveApiKey(type, key) {
  if (!key) { showToast("❌ 请输入 API Key", "error"); return; }
  const data = await chrome.storage.local.get("settings");
  const settings = data.settings || {};
  settings.apiKey = key;
  settings.apiType = type;
  await chrome.storage.local.set({ settings });
  document.querySelector("[name='settings.apiKey']").value = key;
  showToast("✅ API Key 已保存", "success");
}

async function getApiKey(type) {
  // 先看对应输入框，再看存储
  const inputId = type === "deepseek" ? "deepseek-api-key" : "claude-api-key";
  const inputVal = document.getElementById(inputId).value.trim();
  if (inputVal) return inputVal;
  const data = await chrome.storage.local.get("settings");
  if (data.settings?.apiType === type) return data.settings.apiKey || "";
  return "";
}

async function getSettings() {
  const data = await chrome.storage.local.get("settings");
  return data.settings || {};
}

function showProgress(text) {
  document.getElementById("parse-progress").classList.remove("hidden");
  document.getElementById("progress-text").textContent = text;
}

function setProgressText(text) {
  document.getElementById("progress-text").textContent = text;
}

function hideProgress() {
  document.getElementById("parse-progress").classList.add("hidden");
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function fillFormFromObject(obj, prefix) {
  if (!obj) return;
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      fillFormFromObject(value, prefix + key + ".");
    } else {
      const el = document.querySelector(`[name="${CSS.escape(prefix + key)}"]`);
      if (!el) continue;
      if (el.type === "checkbox") el.checked = !!value;
      else el.value = value || "";
    }
  }
}

function setNestedValue(obj, path, value) {
  const keys = path.split(".");
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!cur[keys[i]] || typeof cur[keys[i]] !== "object") cur[keys[i]] = {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
}

function escapeHtml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function showToast(msg, type) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.className = `toast ${type}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.add("hidden"), 4000);
}

init();
