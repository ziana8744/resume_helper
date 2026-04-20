/**
 * Content Script - 注入到所有页面
 * 负责：表单扫描、字段匹配、自动填写
 */

// ────────────────────────────────────────────────
//  字段识别规则（内联，避免 content script 加载问题）
// ────────────────────────────────────────────────
const FIELD_PATTERNS = [
  { resumeKey: "name", keywords: ["姓名", "name", "full.?name", "your.?name", "真实姓名", "申请人姓名"], type: "text" },
  { resumeKey: "gender", keywords: ["性别", "gender", "sex"], type: "select" },
  { resumeKey: "birthday", keywords: ["出生日期", "生日", "birth", "birthday", "date.?of.?birth", "出生年月"], type: "date" },
  { resumeKey: "age", keywords: ["年龄", "age"], type: "text" },
  { resumeKey: "nationality", keywords: ["民族", "nationality", "ethnicity", "国籍"], type: "text" },
  { resumeKey: "idCard", keywords: ["身份证", "id.?card", "id.?number", "证件号"], type: "text" },
  { resumeKey: "politicalStatus", keywords: ["政治面貌", "党员", "political"], type: "select" },
  { resumeKey: "nativePlace", keywords: ["籍贯", "户籍", "native.?place", "hometown"], type: "text" },
  { resumeKey: "currentCity", keywords: ["现居.*城市", "现居.*地", "目前所在城市", "目前城市", "居住城市", "current.*city"], type: "text" },
  { resumeKey: "address", keywords: ["现居.*地址", "联系地址", "通讯地址", "address", "住址"], type: "text" },
  { resumeKey: "phone", keywords: ["手机", "电话", "mobile", "phone", "tel", "联系方式"], type: "tel" },
  { resumeKey: "email", keywords: ["邮箱", "email", "e-mail", "mail", "电子邮件"], type: "email" },
  { resumeKey: "wechat", keywords: ["微信", "wechat", "weixin"], type: "text" },
  { resumeKey: "education.degree", keywords: ["学历", "education", "degree", "最高学历", "学位"], type: "select" },
  { resumeKey: "education.school", keywords: ["学校", "院校", "毕业院校", "毕业学校", "school", "university", "college"], type: "text" },
  { resumeKey: "education.major", keywords: ["专业", "major", "field.?of.?study", "discipline", "所学专业"], type: "text" },
  { resumeKey: "education.graduationDate", keywords: ["毕业.*时间", "毕业.*日期", "毕业年份", "graduation", "grad.*date", "毕业年月"], type: "date" },
  { resumeKey: "education.enrollmentDate", keywords: ["入学.*时间", "入学.*日期", "enrollment", "入学年月"], type: "date" },
  { resumeKey: "education.gpa", keywords: ["gpa", "成绩", "绩点", "grade"], type: "text" },
  { resumeKey: "workExperience.years", keywords: ["工作年限", "工作经验", "experience.*year", "years.*experience", "从业年限"], type: "select" },
  { resumeKey: "workExperience.currentCompany", keywords: ["当前.*公司", "目前.*公司", "现.*公司", "current.*company", "employer"], type: "text" },
  { resumeKey: "workExperience.currentPosition", keywords: ["当前.*职位", "目前.*职位", "现.*职位", "current.*position", "current.*title"], type: "text" },
  { resumeKey: "jobIntention.position", keywords: ["应聘.*职位", "求职.*意向", "期望.*职位", "desired.*position", "job.*title"], type: "text" },
  { resumeKey: "jobIntention.city", keywords: ["期望.*城市", "意向.*城市", "desired.*city", "preferred.*city"], type: "text" },
  { resumeKey: "jobIntention.salary", keywords: ["期望.*薪资", "期望.*薪水", "期望.*工资", "salary.*expectation", "expected.*salary"], type: "text" },
  { resumeKey: "jobIntention.entryDate", keywords: ["到岗时间", "入职.*时间", "available.*date", "start.*date", "能到岗"], type: "text" },
  { resumeKey: "jobIntention.jobType", keywords: ["工作性质", "求职类型", "job.*type", "employment.*type"], type: "select" },
  { resumeKey: "selfIntro", keywords: ["自我介绍", "自我评价", "个人简介", "个人描述", "about.*yourself", "self.?intro", "personal.*statement"], type: "textarea" },
  { resumeKey: "skills", keywords: ["技能", "skills", "专业技能", "技术能力", "掌握技术"], type: "textarea" },
  { resumeKey: "awards", keywords: ["获奖", "荣誉", "奖项", "awards", "honors", "achievements"], type: "textarea" },
  { resumeKey: "maritalStatus", keywords: ["婚姻", "marital", "married"], type: "select" },
  { resumeKey: "englishLevel", keywords: ["英语.*水平", "英语.*能力", "english.*level", "english.*proficiency"], type: "select" },
  { resumeKey: "driversLicense", keywords: ["驾照", "驾驶证", "driver.*license", "driving.*license"], type: "text" },
  { resumeKey: "referrer", keywords: ["应聘来源", "了解渠道", "信息来源", "how.*did.*you.*hear", "招聘渠道"], type: "select" }
];

// select 值映射
const SELECT_VALUE_MAP = {
  gender: { "男": ["男", "male", "先生"], "女": ["女", "female", "女士"] },
  "education.degree": {
    "博士": ["博士", "doctor", "phd"],
    "硕士": ["硕士", "master", "mba", "研究生"],
    "本科": ["本科", "bachelor", "undergraduate", "大学本科"],
    "大专": ["大专", "associate", "specialist", "专科"],
    "高中": ["高中", "high school"]
  },
  politicalStatus: {
    "中共党员": ["中共党员", "党员"],
    "共青团员": ["共青团员", "团员"],
    "群众": ["群众", "none"]
  },
  maritalStatus: {
    "未婚": ["未婚", "single", "unmarried"],
    "已婚": ["已婚", "married"],
    "离异": ["离异", "divorced"]
  },
  "jobIntention.jobType": {
    "全职": ["全职", "full.?time"],
    "兼职": ["兼职", "part.?time"],
    "实习": ["实习", "intern"]
  }
};

// ────────────────────────────────────────────────
//  工具函数
// ────────────────────────────────────────────────

/** 从简历对象按点路径取值 */
function getResumeValue(resume, key) {
  return key.split(".").reduce((obj, k) => (obj && obj[k] !== undefined ? obj[k] : null), resume);
}

/** 获取元素的 label / 上下文文本 */
function getFieldContext(el) {
  const parts = [];

  // name / id / placeholder
  if (el.name) parts.push(el.name);
  if (el.id) parts.push(el.id);
  if (el.placeholder) parts.push(el.placeholder);
  if (el.getAttribute("aria-label")) parts.push(el.getAttribute("aria-label"));

  // label[for]
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label) parts.push(label.textContent.trim());
  }

  // 父级 label
  let parent = el.parentElement;
  for (let i = 0; i < 5 && parent && parent !== document.body; i++) {
    if (parent.tagName === "LABEL") { parts.push(parent.textContent.trim()); break; }
    parent = parent.parentElement;
  }

  // 附近文字
  let sib = el.previousElementSibling;
  for (let i = 0; i < 3 && sib; i++) {
    const t = sib.textContent.trim();
    if (t && t.length < 60) { parts.push(t); break; }
    sib = sib.previousElementSibling;
  }

  return parts.filter(Boolean).join(" ").toLowerCase();
}

/** 根据上下文匹配字段规则 */
function matchPattern(context) {
  for (const pattern of FIELD_PATTERNS) {
    for (const kw of pattern.keywords) {
      try {
        if (new RegExp(kw, "i").test(context)) return pattern;
      } catch (e) {
        if (context.includes(kw.toLowerCase())) return pattern;
      }
    }
  }
  return null;
}

/** 触发框架响应式更新 */
function setNativeValue(el, value) {
  const proto = el.tagName === "TEXTAREA"
    ? window.HTMLTextAreaElement.prototype
    : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
}

/** 填充 select */
function fillSelect(el, value, mapKey) {
  if (!value) return false;
  const aliases = SELECT_VALUE_MAP[mapKey]?.[String(value)] || [String(value)];
  const options = Array.from(el.options);

  for (const opt of options) {
    const text = opt.text.trim().toLowerCase();
    const val = opt.value.trim().toLowerCase();
    for (const alias of aliases) {
      const a = String(alias).toLowerCase();
      if (text === a || val === a || text.includes(a) || a.includes(text)) {
        el.value = opt.value;
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }
  }
  // 正则模糊
  for (const opt of options) {
    const text = opt.text.trim().toLowerCase();
    for (const alias of aliases) {
      try {
        if (new RegExp(String(alias).toLowerCase()).test(text)) {
          el.value = opt.value;
          el.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
      } catch (e) { /* ignore */ }
    }
  }
  return false;
}

/** 填充日期 */
function fillDate(el, value) {
  if (!value) return false;
  let s = String(value)
    .replace(/(\d{4})年(\d{1,2})月(\d{1,2})日/, (_, y, m, d) => `${y}-${m.padStart(2,"0")}-${d.padStart(2,"0")}`)
    .replace(/(\d{4})年(\d{1,2})月/, (_, y, m) => `${y}-${m.padStart(2,"0")}`);

  setNativeValue(el, s);
  return true;
}

/** 统一填充入口 */
function fillElement(el, value, patternKey) {
  if (!el || el.disabled || el.readOnly) return false;
  if (!value && value !== 0) return false;

  const tag = el.tagName.toUpperCase();
  const type = (el.type || "text").toLowerCase();

  if (tag === "SELECT") return fillSelect(el, value, patternKey);
  if (["hidden", "submit", "button", "reset", "file", "image"].includes(type)) return false;
  if (type === "date" || type === "month") return fillDate(el, value);
  if (tag === "TEXTAREA" || tag === "INPUT") {
    setNativeValue(el, String(value));
    return true;
  }
  if (el.contentEditable === "true") {
    el.innerHTML = String(value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  return false;
}

// ────────────────────────────────────────────────
//  主逻辑
// ────────────────────────────────────────────────

let filledCount = 0;
let skippedCount = 0;
const filledElements = new WeakSet();

/** 扫描并填充页面所有表单字段 */
async function fillAllFields(resume) {
  filledCount = 0;
  skippedCount = 0;

  const selectors = [
    "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=file])",
    "textarea",
    "select",
    "[contenteditable=true]"
  ];
  const elements = document.querySelectorAll(selectors.join(", "));

  const results = [];

  for (const el of elements) {
    if (filledElements.has(el)) continue;
    if (isInvisible(el)) continue;

    const context = getFieldContext(el);
    if (!context) continue;

    const pattern = matchPattern(context);
    if (!pattern) {
      skippedCount++;
      continue;
    }

    const value = getResumeValue(resume, pattern.resumeKey);
    if (value === null || value === undefined || value === "") {
      skippedCount++;
      continue;
    }

    const success = fillElement(el, value, pattern.resumeKey);
    if (success) {
      filledElements.add(el);
      filledCount++;
      results.push({ field: pattern.resumeKey, value, context: context.substring(0, 40) });
    } else {
      skippedCount++;
    }
  }

  return { filledCount, skippedCount, results };
}

/** 判断元素是否不可见 */
function isInvisible(el) {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return true;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return true;
  return false;
}

/** 使用 AI 分析页面上的未识别字段（可选功能） */
async function aiAnalyzeFields(resume, apiKey) {
  const unknownFields = [];
  const elements = document.querySelectorAll("input, textarea, select");

  for (const el of elements) {
    if (filledElements.has(el)) continue;
    if (isInvisible(el)) continue;
    const context = getFieldContext(el);
    if (context && !matchPattern(context)) {
      unknownFields.push({ context, tag: el.tagName, type: el.type });
    }
  }

  if (unknownFields.length === 0) return { aiResults: [] };

  const prompt = `你是一个简历填写助手。以下是网页表单中无法自动识别的字段信息，请帮我判断每个字段对应什么简历信息，并从给定的简历数据中提取填写值。

简历数据：
${JSON.stringify(resume, null, 2)}

未识别字段：
${JSON.stringify(unknownFields, null, 2)}

请返回 JSON 数组，格式如下（只返回能确定的字段，不确定的跳过）：
[{"context": "字段上下文", "value": "应填入的值"}]

只返回 JSON，不要其他内容。`;

  try {
    const response = await chrome.runtime.sendMessage({
      type: "CALL_AI",
      payload: { apiKey, prompt }
    });

    if (response.error) throw new Error(response.error);

    const aiResults = JSON.parse(response.content);
    return { aiResults };
  } catch (e) {
    console.warn("[AI简历填写] AI分析失败:", e.message);
    return { aiResults: [] };
  }
}

// ────────────────────────────────────────────────
//  消息监听
// ────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "FILL_FORM") {
    const { resume, useAI, apiKey } = message;

    (async () => {
      try {
        const result = await fillAllFields(resume);

        // 如果启用了 AI 辅助，分析剩余字段
        if (useAI && apiKey) {
          const aiResult = await aiAnalyzeFields(resume, apiKey);
          result.aiResults = aiResult.aiResults;
        }

        sendResponse({ success: true, ...result });
      } catch (e) {
        sendResponse({ success: false, error: e.message });
      }
    })();

    return true; // 异步响应
  }

  if (message.type === "SCAN_FIELDS") {
    // 扫描页面字段但不填写
    const elements = document.querySelectorAll("input, textarea, select");
    const fields = [];
    for (const el of elements) {
      if (isInvisible(el)) continue;
      const context = getFieldContext(el);
      const pattern = matchPattern(context);
      fields.push({
        context: context.substring(0, 60),
        matched: pattern?.resumeKey || null,
        tag: el.tagName,
        type: el.type
      });
    }
    sendResponse({ fields });
  }
});

// ────────────────────────────────────────────────
//  页面注入浮动按钮（快速触发）
// ────────────────────────────────────────────────
function injectFloatingButton() {
  // 避免重复注入
  if (document.getElementById("ai-resume-filler-btn")) return;
  // 只在包含表单的页面注入
  if (!document.querySelector("form, input, textarea, select")) return;

  const btn = document.createElement("div");
  btn.id = "ai-resume-filler-btn";
  btn.innerHTML = `
    <div style="
      position: fixed;
      bottom: 80px;
      right: 20px;
      width: 52px;
      height: 52px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 50%;
      box-shadow: 0 4px 15px rgba(102,126,234,0.5);
      cursor: pointer;
      z-index: 999999;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      transition: transform 0.2s;
      title: AI自动填写简历"
    " onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform='scale(1)'">
      📝
    </div>
  `;

  btn.querySelector("div").addEventListener("click", async () => {
    const data = await chrome.storage.local.get(["resume", "settings"]);
    if (!data.resume) {
      alert("请先在插件选项页配置您的简历信息！\n点击插件图标 → 设置简历");
      chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
      return;
    }
    const result = await chrome.runtime.sendMessage({
      type: "FILL_FORM",
      resume: data.resume,
      useAI: data.settings?.useAI || false,
      apiKey: data.settings?.apiKey || ""
    });
    if (result.success) {
      showToast(`✅ 已填写 ${result.filledCount} 个字段`);
    } else {
      showToast(`❌ 填写失败: ${result.error}`, "error");
    }
  });

  document.body.appendChild(btn);
}

function showToast(msg, type = "success") {
  const toast = document.createElement("div");
  toast.style.cssText = `
    position: fixed;
    bottom: 140px;
    right: 20px;
    padding: 10px 18px;
    background: ${type === "success" ? "#4CAF50" : "#f44336"};
    color: white;
    border-radius: 8px;
    font-size: 14px;
    z-index: 999999;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    animation: slideIn 0.3s ease;
  `;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// 等待页面加载完成后注入浮动按钮
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", injectFloatingButton);
} else {
  injectFloatingButton();
}

// 监听动态加载的内容（SPA 应用）
const observer = new MutationObserver(() => {
  if (!document.getElementById("ai-resume-filler-btn")) {
    injectFloatingButton();
  }
});
observer.observe(document.body, { childList: true, subtree: true });
