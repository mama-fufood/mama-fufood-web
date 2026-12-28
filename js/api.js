// 呼叫後端。管理後台用我們自己簽發的 session(登入時用 Google 憑證換來的),存在這個瀏覽器的
// localStorage;不用 Google ID token 當長期憑證(它一小時就過期)。
(function () {
  const KEY = "mff_admin_token";
  const cfg = window.MFF_CONFIG;

  function token() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function setToken(t) {
    try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch (e) { /* 私密瀏覽 */ }
  }

  // Render 免費方案閒置 15 分鐘會休眠,喚醒約一分鐘:第一次請求給長一點的時間。
  // 401 只結束送出去的那個 session,不是回應回來時存著的那個:舊 session 的慢回應
  // 不能把剛重新登入的 session 登出。
  function endSession(sent) {
    if (token() === sent) setToken(null);
  }

  // session: the sign-in to send, the stored one unless said otherwise (null: none).
  async function call(method, path, body, { timeoutMs = 75000, raw = false, session = token() } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const headers = {};
    if (session) headers["Authorization"] = "Bearer " + session;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let resp;
    try {
      resp = await fetch(cfg.apiBase + path, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl.signal,
      });
    } catch (e) {
      throw { status: 0, error: "連不上後端（可能正在喚醒，請等一下再試）" };
    } finally {
      clearTimeout(timer);
    }
    if (raw && resp.ok) return resp;
    let data = {}, readable = true;
    try { data = await resp.json(); } catch (e) { readable = false; }
    if (!resp.ok) {
      if (resp.status === 401) endSession(session);
      throw { status: resp.status, code: data.code, error: data.error || `後端回應錯誤（${resp.status}）` };
    }
    // 說成功卻看不懂的回應是錯誤,不是空的回應:當成空的顯示,會被當成「什麼都沒有」。
    if (!readable) throw { status: resp.status, error: "後端回應的內容看不懂，請重新整理再試" };
    return data;
  }

  window.mffApi = { call, token, setToken };
})();
