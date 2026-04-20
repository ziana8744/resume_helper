/**
 * 表单填充器 - 核心填充逻辑
 */

/**
 * 触发 React/Vue 等框架的响应式更新
 * 直接设置 value 对框架无效，需要模拟原生事件
 */
function setNativeValue(element, value) {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype, "value"
  )?.set;
  const nativeTextareaSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype, "value"
  )?.set;

  if (element.tagName === "TEXTAREA" && nativeTextareaSetter) {
    nativeTextareaSetter.call(element, value);
  } else if (nativeInputValueSetter) {
    nativeInputValueSetter.call(element, value);
  } else {
    element.value = value;
  }

  // 触发 React/Vue 监听的事件
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  element.dispatchEvent(new Event("blur", { bubbles: true }));
}

/**
 * 填充文本输入框
 */
function fillTextField(element, value) {
  if (!value) return false;
  element.focus();
  setNativeValue(element, String(value));
  return true;
}

/**
 * 填充 select 下拉框
 * 支持模糊匹配选项文本
 */
function fillSelectField(element, value, valueMap) {
  if (!value) return false;

  const options = Array.from(element.options);
  const targetValues = valueMap ? (valueMap[value] || [value]) : [value];

  // 精确匹配 option value 或 text
  for (const opt of options) {
    const optText = opt.text.trim().toLowerCase();
    const optValue = opt.value.trim().toLowerCase();
    for (const tv of targetValues) {
      const target = String(tv).toLowerCase();
      if (optText === target || optValue === target ||
          optText.includes(target) || target.includes(optText)) {
        element.value = opt.value;
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }
  }

  // 正则模糊匹配
  for (const opt of options) {
    const optText = opt.text.trim().toLowerCase();
    for (const tv of targetValues) {
      try {
        const regex = new RegExp(String(tv).toLowerCase());
        if (regex.test(optText)) {
          element.value = opt.value;
          element.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
      } catch (e) { /* invalid regex, skip */ }
    }
  }

  return false;
}

/**
 * 填充日期字段
 * 支持多种日期格式
 */
function fillDateField(element, value) {
  if (!value) return false;

  // 尝试标准化日期格式 YYYY-MM-DD
  let dateStr = String(value);
  // 处理 "2020年6月" → "2020-06"
  dateStr = dateStr.replace(/(\d{4})年(\d{1,2})月?(\d{0,2})日?/, (_, y, m, d) => {
    return d ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : `${y}-${m.padStart(2, "0")}`;
  });

  const inputType = element.type || "text";
  if (inputType === "month") {
    // YYYY-MM
    const match = dateStr.match(/(\d{4})-(\d{2})/);
    if (match) {
      setNativeValue(element, `${match[1]}-${match[2]}`);
      return true;
    }
  } else if (inputType === "date") {
    // YYYY-MM-DD
    const match = dateStr.match(/(\d{4})-(\d{2})-?(\d{0,2})/);
    if (match) {
      const day = match[3] || "01";
      setNativeValue(element, `${match[1]}-${match[2]}-${day.padStart(2, "0")}`);
      return true;
    }
  } else {
    setNativeValue(element, dateStr);
    return true;
  }
  return false;
}

/**
 * 填充单个表单元素
 */
function fillElement(element, value, pattern, selectValueMap) {
  if (!element || element.disabled || element.readOnly) return false;

  const tag = element.tagName.toUpperCase();

  if (tag === "SELECT") {
    return fillSelectField(element, value, selectValueMap);
  }

  if (tag === "TEXTAREA") {
    return fillTextField(element, value);
  }

  if (tag === "INPUT") {
    const type = (element.type || "text").toLowerCase();
    if (["hidden", "submit", "button", "reset", "file", "image"].includes(type)) {
      return false;
    }
    if (type === "checkbox" || type === "radio") {
      // 处理 checkbox/radio
      const labelText = getLabelText(element).toLowerCase();
      const targetVal = String(value).toLowerCase();
      if (labelText.includes(targetVal) || targetVal.includes(labelText)) {
        if (!element.checked) {
          element.click();
        }
        return true;
      }
      return false;
    }
    if (type === "date" || type === "month") {
      return fillDateField(element, value);
    }
    return fillTextField(element, value);
  }

  // contenteditable div (富文本编辑器)
  if (element.contentEditable === "true") {
    element.focus();
    element.innerHTML = String(value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }

  return false;
}

/**
 * 获取元素关联的 label 文本
 */
function getLabelText(element) {
  // 方式1: for 属性关联
  if (element.id) {
    const label = document.querySelector(`label[for="${element.id}"]`);
    if (label) return label.textContent.trim();
  }
  // 方式2: 父级 label
  let parent = element.parentElement;
  while (parent && parent !== document.body) {
    if (parent.tagName === "LABEL") return parent.textContent.trim();
    parent = parent.parentElement;
  }
  // 方式3: aria-label
  return element.getAttribute("aria-label") || "";
}

/**
 * 获取元素上下文文本（用于字段识别）
 */
function getFieldContext(element) {
  const parts = [
    element.name || "",
    element.id || "",
    element.placeholder || "",
    element.getAttribute("aria-label") || "",
    element.getAttribute("aria-labelledby")
      ? (document.getElementById(element.getAttribute("aria-labelledby"))?.textContent || "")
      : "",
    getLabelText(element),
    // 查找最近的文本标签
    findNearestText(element)
  ];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

/**
 * 查找元素附近的描述文本
 */
function findNearestText(element) {
  // 向前查找同级元素中的文本
  let sibling = element.previousElementSibling;
  for (let i = 0; i < 3 && sibling; i++) {
    const text = sibling.textContent.trim();
    if (text && text.length < 50) return text;
    sibling = sibling.previousElementSibling;
  }

  // 查找父元素的文本（排除子元素）
  const parent = element.parentElement;
  if (parent) {
    const parentText = Array.from(parent.childNodes)
      .filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.textContent.trim())
      .filter(Boolean)
      .join(" ");
    if (parentText) return parentText;
  }

  return "";
}

// 导出
if (typeof module !== "undefined") {
  module.exports = { fillElement, getFieldContext, getLabelText };
}
