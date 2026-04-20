/**
 * 字段识别规则库 - 中英文网申表单字段映射
 * 每个规则包含：关键词列表 + 对应的简历字段路径
 */
const FIELD_PATTERNS = [
  // ──────── 基本信息 ────────
  {
    resumeKey: "name",
    label: "姓名",
    keywords: ["姓名", "name", "full.?name", "your.?name", "真实姓名", "申请人姓名"],
    type: "text"
  },
  {
    resumeKey: "gender",
    label: "性别",
    keywords: ["性别", "gender", "sex"],
    type: "select"
  },
  {
    resumeKey: "birthday",
    label: "出生日期",
    keywords: ["出生日期", "生日", "birth", "birthday", "date.?of.?birth", "出生年月"],
    type: "date"
  },
  {
    resumeKey: "age",
    label: "年龄",
    keywords: ["年龄", "age"],
    type: "text"
  },
  {
    resumeKey: "nationality",
    label: "国籍/民族",
    keywords: ["民族", "nationality", "ethnicity", "国籍"],
    type: "text"
  },
  {
    resumeKey: "idCard",
    label: "身份证号",
    keywords: ["身份证", "id.?card", "id.?number", "证件号"],
    type: "text"
  },
  {
    resumeKey: "politicalStatus",
    label: "政治面貌",
    keywords: ["政治面貌", "党员", "political"],
    type: "select"
  },
  {
    resumeKey: "nativePlace",
    label: "籍贯",
    keywords: ["籍贯", "户籍", "native.?place", "hometown"],
    type: "text"
  },
  {
    resumeKey: "currentCity",
    label: "现居城市",
    keywords: ["现居.*城市", "现居.*地", "目前所在城市", "目前城市", "居住城市", "current.*city", "location"],
    type: "text"
  },
  {
    resumeKey: "address",
    label: "现居地址",
    keywords: ["现居.*地址", "联系地址", "通讯地址", "address", "住址"],
    type: "text"
  },

  // ──────── 联系方式 ────────
  {
    resumeKey: "phone",
    label: "手机号",
    keywords: ["手机", "电话", "mobile", "phone", "tel", "联系方式", "contact"],
    type: "tel"
  },
  {
    resumeKey: "email",
    label: "邮箱",
    keywords: ["邮箱", "email", "e-mail", "mail", "电子邮件"],
    type: "email"
  },
  {
    resumeKey: "wechat",
    label: "微信号",
    keywords: ["微信", "wechat", "weixin"],
    type: "text"
  },

  // ──────── 教育经历 ────────
  {
    resumeKey: "education.degree",
    label: "学历",
    keywords: ["学历", "education", "degree", "最高学历", "学位"],
    type: "select"
  },
  {
    resumeKey: "education.school",
    label: "毕业院校",
    keywords: ["学校", "院校", "毕业院校", "毕业学校", "school", "university", "college", "institution"],
    type: "text"
  },
  {
    resumeKey: "education.major",
    label: "专业",
    keywords: ["专业", "major", "field.?of.?study", "discipline", "所学专业"],
    type: "text"
  },
  {
    resumeKey: "education.graduationDate",
    label: "毕业时间",
    keywords: ["毕业.*时间", "毕业.*日期", "毕业年份", "graduation", "grad.*date", "毕业年月"],
    type: "date"
  },
  {
    resumeKey: "education.enrollmentDate",
    label: "入学时间",
    keywords: ["入学.*时间", "入学.*日期", "enrollment", "入学年月"],
    type: "date"
  },
  {
    resumeKey: "education.gpa",
    label: "GPA/成绩",
    keywords: ["gpa", "成绩", "绩点", "grade"],
    type: "text"
  },
  {
    resumeKey: "education.isFullTime",
    label: "全日制",
    keywords: ["全日制", "full.?time", "学习形式"],
    type: "select"
  },

  // ──────── 工作经历 ────────
  {
    resumeKey: "workExperience.years",
    label: "工作年限",
    keywords: ["工作年限", "工作经验", "experience.*year", "years.*experience", "从业年限"],
    type: "select"
  },
  {
    resumeKey: "workExperience.currentCompany",
    label: "当前公司",
    keywords: ["当前.*公司", "目前.*公司", "现.*公司", "current.*company", "employer"],
    type: "text"
  },
  {
    resumeKey: "workExperience.currentPosition",
    label: "当前职位",
    keywords: ["当前.*职位", "目前.*职位", "现.*职位", "current.*position", "current.*title"],
    type: "text"
  },

  // ──────── 求职意向 ────────
  {
    resumeKey: "jobIntention.position",
    label: "应聘职位",
    keywords: ["应聘.*职位", "求职.*意向", "期望.*职位", "desired.*position", "job.*title", "position.*applied"],
    type: "text"
  },
  {
    resumeKey: "jobIntention.city",
    label: "期望城市",
    keywords: ["期望.*城市", "意向.*城市", "desired.*city", "preferred.*city", "preferred.*location"],
    type: "text"
  },
  {
    resumeKey: "jobIntention.salary",
    label: "期望薪资",
    keywords: ["期望.*薪资", "期望.*薪水", "期望.*工资", "期望.*待遇", "salary.*expectation", "expected.*salary"],
    type: "text"
  },
  {
    resumeKey: "jobIntention.entryDate",
    label: "到岗时间",
    keywords: ["到岗时间", "入职.*时间", "available.*date", "start.*date", "能到岗"],
    type: "text"
  },
  {
    resumeKey: "jobIntention.jobType",
    label: "工作性质",
    keywords: ["工作性质", "求职类型", "job.*type", "employment.*type", "全职", "兼职"],
    type: "select"
  },

  // ──────── 自我介绍 ────────
  {
    resumeKey: "selfIntro",
    label: "自我介绍",
    keywords: ["自我介绍", "自我评价", "个人简介", "个人描述", "about.*yourself", "self.?intro", "personal.*statement", "cover.*letter"],
    type: "textarea"
  },
  {
    resumeKey: "skills",
    label: "专业技能",
    keywords: ["技能", "skills", "专业技能", "技术能力", "掌握技术"],
    type: "textarea"
  },
  {
    resumeKey: "awards",
    label: "获奖经历",
    keywords: ["获奖", "荣誉", "奖项", "awards", "honors", "achievements"],
    type: "textarea"
  },

  // ──────── 其他信息 ────────
  {
    resumeKey: "maritalStatus",
    label: "婚姻状况",
    keywords: ["婚姻", "marital", "married"],
    type: "select"
  },
  {
    resumeKey: "height",
    label: "身高",
    keywords: ["身高", "height"],
    type: "text"
  },
  {
    resumeKey: "weight",
    label: "体重",
    keywords: ["体重", "weight"],
    type: "text"
  },
  {
    resumeKey: "driversLicense",
    label: "驾照",
    keywords: ["驾照", "驾驶证", "driver.*license", "driving.*license"],
    type: "text"
  },
  {
    resumeKey: "englishLevel",
    label: "英语水平",
    keywords: ["英语.*水平", "英语.*能力", "english.*level", "english.*proficiency", "语言能力"],
    type: "select"
  },
  {
    resumeKey: "cet4",
    label: "四级分数",
    keywords: ["英语四级", "cet.?4", "四级.*分数"],
    type: "text"
  },
  {
    resumeKey: "cet6",
    label: "六级分数",
    keywords: ["英语六级", "cet.?6", "六级.*分数"],
    type: "text"
  },
  {
    resumeKey: "computerLevel",
    label: "计算机水平",
    keywords: ["计算机.*水平", "计算机.*等级", "计算机.*能力"],
    type: "select"
  },
  {
    resumeKey: "referrer",
    label: "应聘来源",
    keywords: ["应聘来源", "了解渠道", "信息来源", "how.*did.*you.*hear", "referral.*source", "招聘渠道"],
    type: "select"
  }
];

// 选项值映射（select 字段的选项文本 → 简历数据中对应值）
const SELECT_VALUE_MAP = {
  gender: {
    "男": ["男", "male", "m", "先生"],
    "女": ["女", "female", "f", "女士"]
  },
  "education.degree": {
    "博士": ["博士", "doctor", "phd", "d.phil"],
    "硕士": ["硕士", "master", "mba", "研究生"],
    "本科": ["本科", "bachelor", "undergraduate", "大学本科"],
    "大专": ["大专", "associate", "specialist", "专科"],
    "高中": ["高中", "high school", "senior high"],
    "中专": ["中专", "vocational"]
  },
  politicalStatus: {
    "中共党员": ["中共党员", "党员", "cpc member"],
    "共青团员": ["共青团员", "团员"],
    "群众": ["群众", "none", "no party"]
  },
  maritalStatus: {
    "未婚": ["未婚", "single", "unmarried"],
    "已婚": ["已婚", "married"],
    "离异": ["离异", "divorced"]
  },
  "jobIntention.jobType": {
    "全职": ["全职", "full.?time", "full time"],
    "兼职": ["兼职", "part.?time", "part time"],
    "实习": ["实习", "intern", "internship"]
  },
  englishLevel: {
    "优秀": ["优秀", "excellent", "fluent"],
    "良好": ["良好", "good", "proficient"],
    "一般": ["一般", "fair", "basic"],
    "较差": ["较差", "poor", "limited"]
  }
};

// 导出
if (typeof module !== "undefined") {
  module.exports = { FIELD_PATTERNS, SELECT_VALUE_MAP };
}
