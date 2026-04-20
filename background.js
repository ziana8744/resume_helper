/**
 * Background Service Worker
 * 支持：Claude API / DeepSeek API / 免费纯规则解析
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

  if (message.type === "PARSE_TEXT_FREE") {
    // 免费纯规则解析（不需要 API Key）
    try {
      const resume = parseResumeByRules(message.payload.text);
      sendResponse({ resume });
    } catch (err) {
      sendResponse({ error: err.message });
    }
    return true;
  }

  if (message.type === "CALL_AI") {
    callAI(message.payload)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
  }
});

// ──────────────────────────────────────────────
//  统一 AI 调用（自动选择 Claude 或 DeepSeek）
// ──────────────────────────────────────────────
async function callAI({ apiKey, apiType, model, prompt }) {
  if (apiType === "deepseek") {
    return callDeepSeek({ apiKey, model, prompt });
  }
  return callClaude({ apiKey, model, prompt });
}

/** DeepSeek API（兼容 OpenAI 格式） */
async function callDeepSeek({ apiKey, model, prompt }) {
  if (!apiKey) throw new Error("请填写 DeepSeek API Key");

  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: model || "deepseek-chat",
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }]
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `DeepSeek API 失败: ${response.status}`);
  }

  const data = await response.json();
  return { content: data.choices?.[0]?.message?.content || "" };
}

/** Claude API */
async function callClaude({ apiKey, model, prompt }) {
  if (!apiKey) throw new Error("请填写 Claude API Key");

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
    throw new Error(err.error?.message || `Claude API 失败: ${response.status}`);
  }

  const data = await response.json();
  return { content: data.content?.[0]?.text || "" };
}

// ──────────────────────────────────────────────
//  简历 Schema（AI 解析目标格式）
// ──────────────────────────────────────────────
const RESUME_SCHEMA = `{
  "name": "姓名",
  "gender": "性别（男/女）",
  "birthday": "出生日期 YYYY-MM-DD",
  "age": "年龄数字",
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
    "currentCompany": "当前/最近公司",
    "currentPosition": "当前/最近职位"
  },
  "jobIntention": {
    "position": "期望职位",
    "city": "期望城市",
    "salary": "期望薪资",
    "entryDate": "最快到岗时间",
    "jobType": "工作性质（全职/兼职/实习）"
  },
  "selfIntro": "200字以内的个人简介",
  "skills": "专业技能",
  "awards": "获奖经历"
}`;

function buildParsePrompt(text) {
  return `你是专业简历解析助手。从以下简历文本提取结构化信息。

简历文本：
---
${text.substring(0, 8000)}
---

严格按以下 JSON 格式返回，只返回 JSON，不要加任何解释或代码块标记：
${RESUME_SCHEMA}

要求：找不到的字段留空字符串 ""，日期格式化为 YYYY-MM 或 YYYY-MM-DD，只返回 JSON。`;
}

/** 用 AI 解析简历文本 */
async function parseResumeWithAI({ text, apiKey, apiType, model }) {
  if (!apiKey) throw new Error("请先配置 API Key");

  const prompt = buildParsePrompt(text);
  const result = await callAI({ apiKey, apiType, model, prompt });

  let jsonText = result.content.trim()
    .replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();

  try {
    return { resume: JSON.parse(jsonText) };
  } catch (e) {
    throw new Error("AI 返回格式有误，请重试");
  }
}

/** 用 Claude 的 PDF 文档理解功能解析 PDF */
async function parsePDFWithAI({ base64, apiKey, model }) {
  if (!apiKey) throw new Error("PDF 解析需要 Claude API Key（DeepSeek 暂不支持直接读 PDF，请用「粘贴文字」模式）");

  const prompt = buildParsePrompt("") + "\n注意：直接从上方 PDF 文档中读取简历内容。";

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
            source: { type: "base64", media_type: "application/pdf", data: base64 }
          },
          { type: "text", text: `从这份 PDF 简历中提取结构化信息，严格按以下 JSON 格式返回，只返回 JSON：\n${RESUME_SCHEMA}` }
        ]
      }]
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Claude API 失败: ${response.status}`);
  }

  const data = await response.json();
  let jsonText = (data.content?.[0]?.text || "").trim()
    .replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();

  try {
    return { resume: JSON.parse(jsonText) };
  } catch (e) {
    throw new Error("AI 返回格式有误，请重试");
  }
}

// ──────────────────────────────────────────────
//  免费纯规则解析（不需要任何 API Key）
//  适合格式标准的简历文本
// ──────────────────────────────────────────────
function parseResumeByRules(text) {
  const resume = {
    name: "", gender: "", birthday: "", age: "", nationality: "", idCard: "",
    politicalStatus: "", nativePlace: "", currentCity: "", address: "",
    phone: "", email: "", wechat: "",
    maritalStatus: "", height: "", weight: "", englishLevel: "",
    cet4: "", cet6: "", driversLicense: "",
    education: { degree: "", isFullTime: "", school: "", major: "", enrollmentDate: "", graduationDate: "", gpa: "" },
    workExperience: { years: "", currentCompany: "", currentPosition: "" },
    jobIntention: { position: "", city: "", salary: "", entryDate: "", jobType: "" },
    selfIntro: "", skills: "", awards: ""
  };

  const lines = text.split(/[\n\r]+/).map(l => l.trim()).filter(Boolean);

  // 正则提取各字段
  const extract = (patterns, multiLine = false) => {
    const src = multiLine ? text : lines.join("\n");
    for (const p of patterns) {
      const m = src.match(p);
      if (m && m[1]) return m[1].trim();
    }
    return "";
  };

  // 手机号
  resume.phone = extract([/(?:手机|电话|联系方式|Tel|Phone)[：:\s]*([1][3-9]\d{9})/i, /([1][3-9]\d{9})/]);

  // 邮箱
  resume.email = extract([/(?:邮箱|Email|E-mail)[：:\s]*([\w.+-]+@[\w-]+\.[\w.]+)/i, /([\w.+-]+@[\w-]+\.[\w.]+)/]);

  // 身份证
  resume.idCard = extract([/(?:身份证)[：:\s]*([1-9]\d{16}[\dX])/i, /([1-9]\d{16}[\dX])/]);

  // 性别
  if (/女|female/i.test(text)) resume.gender = "女";
  else if (/男|male/i.test(text)) resume.gender = "男";

  // 政治面貌
  if (/中共党员|党员/i.test(text)) resume.politicalStatus = "中共党员";
  else if (/共青团员|团员/i.test(text)) resume.politicalStatus = "共青团员";
  else if (/群众/i.test(text)) resume.politicalStatus = "群众";

  // 学历
  if (/博士/i.test(text)) resume.education.degree = "博士";
  else if (/硕士|研究生/i.test(text)) resume.education.degree = "硕士";
  else if (/本科|学士/i.test(text)) resume.education.degree = "本科";
  else if (/大专|专科/i.test(text)) resume.education.degree = "大专";

  // 学校（常见关键词后的内容）
  resume.education.school = extract([
    /(?:毕业院校|毕业学校|就读学校|学校)[：:\s]*([^\n，,。]{2,20}(?:大学|学院|学校))/,
    /([^\n，,。]{2,20}(?:大学|学院))/
  ]);

  // 专业
  resume.education.major = extract([/(?:专业)[：:\s]*([^\n，,。]{2,20})/]);

  // 毕业时间
  resume.education.graduationDate = extract([
    /(?:毕业时间|毕业日期|毕业年份)[：:\s]*(\d{4}[-年]\d{1,2})/,
    /(\d{4}[-年]\d{1,2}).*?毕业/
  ]);

  // 期望职位
  resume.jobIntention.position = extract([/(?:应聘职位|求职意向|期望职位|目标岗位)[：:\s]*([^\n，,。]{2,30})/]);

  // 期望薪资
  resume.jobIntention.salary = extract([/(?:期望薪资|期望薪水|期望工资|薪资期望)[：:\s]*([^\n，,。]{2,20})/]);

  // 期望城市
  resume.jobIntention.city = extract([/(?:期望城市|意向城市|期望地点)[：:\s]*([^\n，,。]{2,20})/]);

  // 工作年限
  if (/应届|应届生|在校/i.test(text)) resume.workExperience.years = "应届生";
  else {
    const yearsMatch = text.match(/(\d+)\s*年.*?(?:工作|从业|经验)/);
    if (yearsMatch) {
      const y = parseInt(yearsMatch[1]);
      if (y <= 1) resume.workExperience.years = "1年以内";
      else if (y <= 3) resume.workExperience.years = "1-3年";
      else if (y <= 5) resume.workExperience.years = "3-5年";
      else if (y <= 10) resume.workExperience.years = "5-10年";
      else resume.workExperience.years = "10年以上";
    }
  }

  // CET 四六级
  resume.cet4 = extract([/(?:四级|CET-?4)[：:\s]*(\d{3})/i]);
  resume.cet6 = extract([/(?:六级|CET-?6)[：:\s]*(\d{3})/i]);

  // 英语水平
  if (/英语.*?(?:优秀|流利|CET-?6.*[5-9]\d\d|六级.*[5-9]\d\d)/i.test(text)) resume.englishLevel = "优秀";
  else if (/英语.*?(?:良好|熟练|CET-?6|六级)/i.test(text)) resume.englishLevel = "良好";
  else if (/英语.*?(?:一般|基础|CET-?4|四级)/i.test(text)) resume.englishLevel = "一般";

  // 技能（提取"技能"后的段落）
  const skillsMatch = text.match(/(?:专业技能|技能|Skills?)[：:\s]*\n?([\s\S]{10,300}?)(?:\n\n|$)/i);
  if (skillsMatch) resume.skills = skillsMatch[1].trim().substring(0, 300);

  // 自我介绍（提取"自我评价/个人简介"后的段落）
  const introMatch = text.match(/(?:自我评价|自我介绍|个人简介|个人描述)[：:\s]*\n?([\s\S]{20,500}?)(?:\n\n|$)/i);
  if (introMatch) resume.selfIntro = introMatch[1].trim().substring(0, 500);

  // 获奖
  const awardsMatch = text.match(/(?:获奖|荣誉|奖项)[：:\s]*\n?([\s\S]{10,300}?)(?:\n\n|$)/i);
  if (awardsMatch) resume.awards = awardsMatch[1].trim().substring(0, 300);

  return resume;
}
