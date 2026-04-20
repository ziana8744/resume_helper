/**
 * Background Service Worker
 * 负责：AI API 调用、简历文件解析、消息路由
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

  if (message.type === "PARSE_RESUME_WITH_AI") {
    parseResumeWithAI(message.payload)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.type === "PARSE_PDF_WITH_AI") {
    parsePDFWithAI(message.payload)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.type === "CALL_AI") {
    callClaude(message.payload)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.type === "GET_RESUME") {
    chrome.storage.local.get("resume", (data) => {
      sendResponse({ resume: data.resume || null });
    });
    return true;
  }

  if (message.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
  }
});

// ──────────────────────────────────────────────
//  用 Claude API 解析简历文本 → 结构化 JSON
// ──────────────────────────────────────────────

const RESUME_SCHEMA = `{
  "name": "姓名",
  "gender": "性别（男/女）",
  "birthday": "出生日期，格式 YYYY-MM-DD",
  "age": "年龄（数字）",
  "nationality": "民族",
  "idCard": "身份证号",
  "politicalStatus": "政治面貌（中共党员/共青团员/群众）",
  "nativePlace": "籍贯",
  "currentCity": "现居城市",
  "address": "详细地址",
  "phone": "手机号",
  "email": "邮箱",
  "wechat": "微信号",
  "maritalStatus": "婚姻状况（未婚/已婚/离异）",
  "height": "身高cm",
  "weight": "体重kg",
  "englishLevel": "英语水平（优秀/良好/一般/较差）",
  "cet4": "四级分数",
  "cet6": "六级分数",
  "driversLicense": "驾照类型",
  "education": {
    "degree": "学历（博士/硕士/本科/大专/高中）",
    "isFullTime": "全日制/非全日制",
    "school": "毕业院校",
    "major": "专业",
    "enrollmentDate": "入学时间 YYYY-MM",
    "graduationDate": "毕业时间 YYYY-MM",
    "gpa": "GPA或平均分"
  },
  "workExperience": {
    "years": "工作年限（应届生/1年以内/1-3年/3-5年/5-10年/10年以上）",
    "currentCompany": "当前/最近公司名称",
    "currentPosition": "当前/最近职位"
  },
  "jobIntention": {
    "position": "期望职位",
    "city": "期望城市",
    "salary": "期望薪资",
    "entryDate": "最快到岗时间",
    "jobType": "工作性质（全职/兼职/实习）"
  },
  "selfIntro": "自我介绍（200字以内的概括）",
  "skills": "专业技能描述",
  "awards": "获奖经历"
}`;

async function parseResumeWithAI({ text, apiKey, model }) {
  if (!apiKey) throw new Error("请先在「AI设置」中填写 Claude API Key");

  const prompt = `你是一个专业的简历解析助手。请从以下简历文本中提取结构化信息。

简历文本：
---
${text.substring(0, 8000)}
---

请严格按照以下 JSON 格式返回，只返回 JSON，不要加任何解释或 markdown 代码块：
${RESUME_SCHEMA}

注意：
- 找不到的字段留空字符串 ""
- 日期统一格式化为 YYYY-MM 或 YYYY-MM-DD
- 自我介绍请基于简历内容生成一段200字以内的个人简介
- 只返回 JSON，不要有任何其他文字`;

  const result = await callClaude({ apiKey, model, prompt });

  // 提取 JSON（处理 Claude 可能包裹 ```json 的情况）
  let jsonText = result.content.trim();
  jsonText = jsonText.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();

  try {
    const resume = JSON.parse(jsonText);
    return { resume };
  } catch (e) {
    throw new Error("AI 返回的数据格式有误，请重试。原始内容：" + jsonText.substring(0, 200));
  }
}

// ──────────────────────────────────────────────
//  直接用 Claude API 的 PDF 文档理解功能解析
// ──────────────────────────────────────────────
async function parsePDFWithAI({ base64, apiKey, model }) {
  if (!apiKey) throw new Error("请先在「AI设置」中填写 Claude API Key");

  const prompt = `你是一个专业的简历解析助手。请从这份 PDF 简历中提取结构化信息。

请严格按照以下 JSON 格式返回，只返回 JSON，不要加任何解释或 markdown 代码块：
${RESUME_SCHEMA}

注意：
- 找不到的字段留空字符串 ""
- 日期统一格式化为 YYYY-MM 或 YYYY-MM-DD
- 自我介绍请基于简历内容生成一段200字以内的个人简介
- 只返回 JSON，不要有任何其他文字`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: model || "claude-sonnet-4-6",
      max_tokens: 2048,
      messages: [{
        role: "user",
        content: [
          {
            type: "document",
            source: {
              type: "base64",
              media_type: "application/pdf",
              data: base64
            }
          },
          {
            type: "text",
            text: prompt
          }
        ]
      }]
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `API 请求失败: ${response.status}`);
  }

  const data = await response.json();
  let jsonText = (data.content?.[0]?.text || "").trim();
  jsonText = jsonText.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();

  try {
    const resume = JSON.parse(jsonText);
    return { resume };
  } catch (e) {
    throw new Error("AI 返回格式有误，请重试");
  }
}

// ──────────────────────────────────────────────
//  通用 Claude API 调用
// ──────────────────────────────────────────────
async function callClaude({ apiKey, model, prompt }) {
  if (!apiKey) throw new Error("未配置 API Key");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: model || "claude-haiku-4-5-20251001",
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }]
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `API 请求失败: ${response.status}`);
  }

  const data = await response.json();
  return { content: data.content?.[0]?.text || "" };
}
