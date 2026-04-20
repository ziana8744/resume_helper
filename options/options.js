/**
 * Options 页面脚本
 * 核心功能：上传 Word/PDF → AI 解析 → 填充表单
 */

// ──────────────────────────────────────────────
//  Tab 切换
// ──────────────────────────────────────────────
let currentTab = "upload";

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    currentTab = tab.dataset.tab;
    document.getElementById(`tab-${currentTab}`).classList.add("active");
    // 上传页不显示底部保存按钮
    document.getElementById("bottom-bar").style.display =
      currentTab === "upload" ? "none" : "flex";
  });
});

// ──────────────────────────────────────────────
//  初始化
// ──────────────────────────────────────────────
async function init() {
  const data = await chrome.storage.local.get(["resume", "settings"]);
  const resume = data.resume;
  const settings = data.settings || {};

  // 填充表单字段
  fillFormFromObject(resume || {}, "");
  fillFormFromObject(settings, "settings.");

  // 显示已有简历
  if (resume && resume.name) {
    showExistingResume(resume);
    document.getElementById("quick-api-box").classList.add("hidden");
  }

  // 隐藏 API Key 配置框（如果已配置）
  if (settings.apiKey) {
    document.getElementById("quick-api-box").classList.add("hidden");
    document.getElementById("quick-api-key").value = settings.apiKey;
  }

  // 隐藏底部保存按钮（当前在上传页）
  document.getElementById("bottom-bar").style.display = "none";

  // AI 开关
  if (settings.useAI) document.getElementById("use-ai").checked = true;
}

// ──────────────────────────────────────────────
//  快速保存 API Key
// ──────────────────────────────────────────────
document.getElementById("btn-save-api-key").addEventListener("click", async () => {
  const key = document.getElementById("quick-api-key").value.trim();
  if (!key) { showToast("请输入 API Key", "error"); return; }

  const data = await chrome.storage.local.get("settings");
  const settings = data.settings || {};
  settings.apiKey = key;
  await chrome.storage.local.set({ settings });

  // 同步到设置页面输入框
  document.querySelector("[name='settings.apiKey']").value = key;

  document.getElementById("quick-api-box").classList.add("hidden");
  showToast("✅ API Key 已保存", "success");
});

// ──────────────────────────────────────────────
//  文件上传 & 解析
// ──────────────────────────────────────────────
const dropZone = document.getElementById("drop-zone");
const fileInput = document.getElementById("file-input");

// 拖拽事件
dropZone.addEventListener("dragover", e => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
dropZone.addEventListener("drop", e => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

// 点击选择文件
fileInput.addEventListener("change", e => {
  const file = e.target.files[0];
  if (file) handleFile(file);
  e.target.value = "";
});

// 拖拽区点击也能选文件
dropZone.addEventListener("click", (e) => {
  if (e.target.tagName !== "BUTTON") fileInput.click();
});

async function handleFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["docx", "pdf"].includes(ext)) {
    showToast("❌ 仅支持 .docx（Word）和 .pdf 格式", "error");
    return;
  }

  // 检查 API Key
  const data = await chrome.storage.local.get("settings");
  const apiKey = data.settings?.apiKey || document.getElementById("quick-api-key").value.trim();
  const model = data.settings?.model || "claude-sonnet-4-6";

  if (!apiKey) {
    showToast("❌ 请先配置 Claude API Key", "error");
    document.getElementById("quick-api-box").classList.remove("hidden");
    return;
  }

  // 显示进度
  dropZone.classList.add("hidden");
  document.getElementById("existing-resume").classList.add("hidden");
  document.getElementById("parse-result").classList.add("hidden");
  document.getElementById("parse-progress").classList.remove("hidden");
  setProgress("正在读取文件...");

  try {
    let resume;

    if (ext === "pdf") {
      resume = await parsePDF(file, apiKey, model);
    } else {
      resume = await parseDocx(file, apiKey, model);
    }

    document.getElementById("parse-progress").classList.add("hidden");
    showParseResult(resume);
  } catch (err) {
    document.getElementById("parse-progress").classList.add("hidden");
    dropZone.classList.remove("hidden");
    showToast("❌ 解析失败：" + err.message, "error");
  }
}

/** 解析 PDF：读取 base64 → 发给 Claude 的 document API */
async function parsePDF(file, apiKey, model) {
  setProgress("正在读取 PDF 文件...");
  const base64 = await fileToBase64(file);

  setProgress("AI 正在识别简历内容（约需 10-20 秒）...");
  const response = await chrome.runtime.sendMessage({
    type: "PARSE_PDF_WITH_AI",
    payload: { base64, apiKey, model }
  });

  if (response.error) throw new Error(response.error);
  return response.resume;
}

/** 解析 DOCX：mammoth 提取文本 → Claude 解析 */
async function parseDocx(file, apiKey, model) {
  setProgress("正在解析 Word 文件...");

  // mammoth 提取纯文本
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const text = result.value;

  if (!text || text.trim().length < 10) {
    throw new Error("Word 文件内容为空或无法读取");
  }

  setProgress("AI 正在识别简历内容（约需 10-20 秒）...");
  const response = await chrome.runtime.sendMessage({
    type: "PARSE_RESUME_WITH_AI",
    payload: { text, apiKey, model }
  });

  if (response.error) throw new Error(response.error);
  return response.resume;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // 去掉 data:...;base64, 前缀
      const base64 = reader.result.split(",")[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function setProgress(text) {
  document.getElementById("progress-text").textContent = text;
}

// ──────────────────────────────────────────────
//  显示解析结果预览
// ──────────────────────────────────────────────
let pendingResume = null;

function showParseResult(resume) {
  pendingResume = resume;

  const previewEl = document.getElementById("result-preview");
  previewEl.innerHTML = "";

  const displayFields = [
    ["姓名", resume.name],
    ["性别", resume.gender],
    ["出生日期", resume.birthday],
    ["手机号", resume.phone],
    ["邮箱", resume.email],
    ["学历", resume.education?.degree],
    ["毕业院校", resume.education?.school],
    ["专业", resume.education?.major],
    ["毕业时间", resume.education?.graduationDate],
    ["工作年限", resume.workExperience?.years],
    ["当前公司", resume.workExperience?.currentCompany],
    ["当前职位", resume.workExperience?.currentPosition],
    ["期望职位", resume.jobIntention?.position],
    ["期望薪资", resume.jobIntention?.salary],
    ["期望城市", resume.jobIntention?.city],
    ["自我介绍", resume.selfIntro ? resume.selfIntro.substring(0, 60) + "..." : ""],
    ["专业技能", resume.skills ? resume.skills.substring(0, 60) + "..." : ""],
  ];

  for (const [label, value] of displayFields) {
    if (!value) continue;
    const item = document.createElement("div");
    item.className = "preview-item";
    item.innerHTML = `<span class="preview-label">${label}</span><span class="preview-value">${escapeHtml(String(value))}</span>`;
    previewEl.appendChild(item);
  }

  document.getElementById("parse-result").classList.remove("hidden");
}

// 确认保存
document.getElementById("btn-confirm-resume").addEventListener("click", async () => {
  if (!pendingResume) return;

  await chrome.storage.local.set({ resume: pendingResume });

  // 填充设置页面表单
  fillFormFromObject(pendingResume, "");

  // 更新显示
  document.getElementById("parse-result").classList.add("hidden");
  dropZone.classList.remove("hidden");
  showExistingResume(pendingResume);
  pendingResume = null;

  showToast(`✅ 简历已保存！${pendingResume?.name ? pendingResume.name + "，" : ""}现在可以去任意招聘网站使用了`, "success");
  showToast("✅ 简历已保存！现在可以去任意招聘网站一键填写了", "success");
});

// 重新上传
document.getElementById("btn-re-upload").addEventListener("click", () => {
  document.getElementById("parse-result").classList.add("hidden");
  dropZone.classList.remove("hidden");
  pendingResume = null;
});

// ──────────────────────────────────────────────
//  显示已有简历
// ──────────────────────────────────────────────
function showExistingResume(resume) {
  const el = document.getElementById("existing-resume");
  document.getElementById("existing-name").textContent =
    `👤 ${resume.name || "未知姓名"} · ${resume.education?.degree || ""} · ${resume.education?.school || ""}`;
  document.getElementById("existing-detail").textContent =
    `${resume.phone || ""} · ${resume.email || ""} · 期望：${resume.jobIntention?.position || "未填写"}`;
  el.classList.remove("hidden");
  dropZone.classList.add("hidden");
}

// 重新上传按钮
document.getElementById("btn-update-resume").addEventListener("click", () => {
  document.getElementById("existing-resume").classList.add("hidden");
  dropZone.classList.remove("hidden");
});

// ──────────────────────────────────────────────
//  保存手动填写的表单
// ──────────────────────────────────────────────
document.getElementById("btn-save").addEventListener("click", async () => {
  const form = document.getElementById("resume-form");
  const resume = {};
  const settings = {};

  form.querySelectorAll("[name]").forEach(el => {
    const name = el.name;
    const isSettings = name.startsWith("settings.");
    const value = el.type === "checkbox" ? el.checked : el.value.trim();
    if (!value && value !== false) return;
    if (isSettings) {
      settings[name.replace("settings.", "")] = value;
    } else {
      setNestedValue(resume, name, value);
    }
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
    const text = await file.text();
    const data = JSON.parse(text);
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
  if (!confirm("确定要清空所有简历数据吗？")) return;
  await chrome.storage.local.clear();
  document.getElementById("resume-form").reset();
  document.getElementById("existing-resume").classList.add("hidden");
  dropZone.classList.remove("hidden");
  document.getElementById("quick-api-box").classList.remove("hidden");
  showToast("✅ 数据已清空", "success");
});

// ──────────────────────────────────────────────
//  工具函数
// ──────────────────────────────────────────────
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
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add("hidden"), 4000);
}

// 启动
init();
