/** Options 页面脚本 */

// ──────────────────────────────────────────────
//  Tab 切换
// ──────────────────────────────────────────────
document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
  });
});

// AI 开关切换显示配置
document.getElementById("use-ai").addEventListener("change", function () {
  document.getElementById("ai-config").classList.toggle("hidden", !this.checked);
});

// ──────────────────────────────────────────────
//  加载已保存数据
// ──────────────────────────────────────────────
async function loadData() {
  const data = await chrome.storage.local.get(["resume", "settings"]);
  const resume = data.resume || {};
  const settings = data.settings || {};

  const form = document.getElementById("resume-form");

  // 填充 resume 字段
  fillFormFromObject(form, resume, "");

  // 填充 settings 字段
  fillFormFromObject(form, settings, "settings.");

  // AI 开关状态
  if (settings.useAI) {
    document.getElementById("use-ai").checked = true;
    document.getElementById("ai-config").classList.remove("hidden");
  }
}

function fillFormFromObject(form, obj, prefix) {
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      fillFormFromObject(form, value, prefix + key + ".");
    } else {
      const name = prefix + key;
      const el = form.querySelector(`[name="${CSS.escape(name)}"]`);
      if (!el) continue;
      if (el.type === "checkbox") {
        el.checked = !!value;
      } else {
        el.value = value || "";
      }
    }
  }
}

// ──────────────────────────────────────────────
//  保存数据
// ──────────────────────────────────────────────
document.getElementById("btn-save").addEventListener("click", async () => {
  const form = document.getElementById("resume-form");
  const resume = {};
  const settings = {};

  // 遍历所有有 name 属性的表单元素
  const elements = form.querySelectorAll("[name]");
  for (const el of elements) {
    const name = el.name;
    const isSettings = name.startsWith("settings.");

    let value;
    if (el.type === "checkbox") value = el.checked;
    else value = el.value.trim();

    if (!value && value !== false) continue;

    if (isSettings) {
      const key = name.replace("settings.", "");
      settings[key] = value;
    } else {
      setNestedValue(resume, name, value);
    }
  }

  await chrome.storage.local.set({ resume, settings });
  showToast("✅ 设置已保存！", "success");
});

/** 按点路径设置嵌套对象的值 */
function setNestedValue(obj, path, value) {
  const keys = path.split(".");
  let current = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!current[keys[i]] || typeof current[keys[i]] !== "object") {
      current[keys[i]] = {};
    }
    current = current[keys[i]];
  }
  current[keys[keys.length - 1]] = value;
}

// ──────────────────────────────────────────────
//  导出 / 导入
// ──────────────────────────────────────────────
document.getElementById("btn-export").addEventListener("click", async () => {
  const data = await chrome.storage.local.get(["resume", "settings"]);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `resume-data-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("btn-import").addEventListener("click", () => {
  document.getElementById("import-file").click();
});

document.getElementById("import-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (data.resume) {
      await chrome.storage.local.set({ resume: data.resume, settings: data.settings || {} });
      await loadData();
      showToast("✅ 简历数据导入成功！", "success");
    } else {
      showToast("❌ 文件格式不正确", "error");
    }
  } catch (e) {
    showToast("❌ 导入失败：" + e.message, "error");
  }
  e.target.value = "";
});

// ──────────────────────────────────────────────
//  清空数据
// ──────────────────────────────────────────────
document.getElementById("btn-clear").addEventListener("click", async () => {
  if (!confirm("确定要清空所有简历数据吗？此操作不可撤销。")) return;
  await chrome.storage.local.clear();
  document.getElementById("resume-form").reset();
  showToast("✅ 数据已清空", "success");
});

// ──────────────────────────────────────────────
//  Toast 提示
// ──────────────────────────────────────────────
function showToast(msg, type) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.className = `toast ${type}`;
  setTimeout(() => toast.classList.add("hidden"), 3000);
}

// ──────────────────────────────────────────────
//  初始化
// ──────────────────────────────────────────────
loadData();
