"use client";

import { useEffect, useState } from "react";

export function OpenAIKeySettings() {
  const [configured, setConfigured] = useState(false);
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void fetch("/api/openai-key", { cache: "no-store" }).then((response) => response.json()).then((data) => setConfigured(Boolean(data.configured))).catch(() => setMessage("Не удалось проверить настройки OpenAI")); }, []);
  async function change(method: "PUT" | "DELETE") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/openai-key", { method, headers: { "Content-Type": "application/json" }, ...(method === "PUT" ? { body: JSON.stringify({ key }) } : {}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Не удалось сохранить настройки");
      setConfigured(result.configured); setKey("");
      setMessage(method === "PUT" ? "Ключ сохранён" : "Ключ удалён");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка сохранения"); }
    finally { setBusy(false); }
  }
  async function check() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/openai-key", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Не удалось проверить подключение");
      setMessage("OpenAI подключён, модель доступна");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка проверки"); }
    finally { setBusy(false); }
  }
  return <section className="panel settings-section"><header className="settings-section-heading"><div><h2>Распознавание CAPTCHA</h2><p>GPT-6 Luna распознаёт изображение проверки HH. Запросы к OpenAI оплачиваются по тарифу API.</p></div></header>
    <div className="settings-section-body"><label className="field-group full-span"><span>Ключ OpenAI API</span>
      <input type="password" autoComplete="off" value={key} onChange={(event) => setKey(event.target.value)} placeholder={configured ? "Ключ сохранён; введите новый для замены" : "sk-..."} />
      <small>Передаётся только изображение CAPTCHA. Ключ хранится на сервере отдельно для вашего аккаунта и не входит в экспорт настроек.</small>
    </label><div className="form-actions full-span"><button className="button primary" type="button" disabled={busy || !key.trim()} onClick={() => void change("PUT")}>Сохранить ключ</button>
      {configured && <button className="button secondary" type="button" disabled={busy} onClick={() => void change("DELETE")}>Удалить ключ</button>}
      {configured && <button className="button secondary" type="button" disabled={busy} onClick={() => void check()}>Проверить подключение</button>}
      {message && <span role="status">{message}</span>}</div></div></section>;
}
