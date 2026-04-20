/**
 * Background Service Worker
 * 负责：AI API 调用、跨域请求、消息路由
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "CALL_AI") {
    callAI(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true; // 保持消息通道开放（异步响应）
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

/**
 * 调用 Claude AI API
 * 用于智能字段匹配（当规则匹配失败时的兜底）
 */
async function callAI({ apiKey, model, prompt }) {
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
      max_tokens: 1024,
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
