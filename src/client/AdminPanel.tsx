import React, { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage, RegisteredUser } from "../shared";

type AdminUser = RegisteredUser & { createdAt: string };
type Overview = { users: number; banned: number; messages: number; connections: number };
type Page<T> = { items: T[]; total: number };

export function AdminPanel({ token, currentUserId, onClose }: {
  token: string; currentUserId: string; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"users" | "messages">("users");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [hours, setHours] = useState("24");

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); previous?.focus(); };
  }, []);

  const request = useCallback(async <T,>(path: string, body?: Record<string, unknown>, signal?: AbortSignal): Promise<T> => {
    const response = await fetch(`/api/admin/${path}`, {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
    const data = await response.json() as T & { error?: string };
    if (!response.ok) throw new Error(data.error || "Admin request failed.");
    return data;
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(async () => {
      try {
        const [stats, page] = await Promise.all([
          request<Overview>("overview", undefined, controller.signal),
          request<Page<AdminUser | ChatMessage>>(`${tab}?q=${encodeURIComponent(query)}&offset=${offset}`, undefined, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        if (offset > 0 && offset >= page.total) { setOffset(Math.max(0, Math.floor((page.total - 1) / 50) * 50)); return; }
        setOverview(stats);
        setTotal(page.total);
        if (tab === "users") setUsers(page.items as AdminUser[]);
        else setMessages(page.items as ChatMessage[]);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load admin panel.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [request, tab, query, offset, revision]);

  const act = async (path: string, body: Record<string, unknown>, confirmation: string) => {
    if (!confirm(confirmation)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request<{ deleted?: number }>(path, body);
      setNotice(result.deleted === undefined ? "User updated." : `${result.deleted} message${result.deleted === 1 ? "" : "s"} deleted. Media cleanup runs in the background.`);
      setRevision(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : "Action failed."); }
    finally { setBusy(false); }
  };

  return <dialog ref={dialog} className="admin-panel" aria-labelledby="admin-title" onClose={onClose}>
    <header className="admin-header">
      <div><span className="admin-eyebrow">CHAT MANAGEMENT</span><h2 id="admin-title">Admin console</h2><p>Moderate the conversation and manage your community.</p></div>
      <button type="button" onClick={onClose} aria-label="Close admin console" className="admin-close">×</button>
    </header>
    <div className="admin-body">
      <div className="admin-stats" aria-label="Chat statistics">
        {([ ["Registered users", overview?.users], ["Banned accounts", overview?.banned], ["Stored messages", overview?.messages], ["Connections", overview?.connections] ] as const).map(([label, value]) => <div className="admin-stat" key={label}><strong>{value ?? "—"}</strong><span>{label}</span></div>)}
      </div>
      <div className="admin-filters">
      <div className="admin-toolbar">
        <div className="admin-tabs" aria-label="Management views">
          {(["users", "messages"] as const).map(value => <button type="button" key={value} aria-pressed={tab === value} className={tab === value ? "selected" : ""} onClick={() => { setTab(value); setQuery(""); setOffset(0); }}>{value === "users" ? "Users" : "Messages"}</button>)}
        </div>
        <button type="button" disabled={busy || loading} onClick={() => setRevision(value => value + 1)}>Refresh</button>
      </div>
      <label className="admin-search"><span>{tab === "users" ? "Find a user" : "Find a message"}</span><input type="search" value={query} placeholder={tab === "users" ? "Search nickname or email…" : "Search sender or message…"} onChange={event => { setQuery(event.target.value); setOffset(0); }} /></label>
      </div>
      {error && <div className="admin-error" role="alert">{error} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
      {notice && <div className="admin-notice" role="status">{notice}</div>}
      {loading ? <p role="status" className="admin-empty">Loading {tab}…</p> : !error && <>
        {total === 0 ? <p className="admin-empty">{query ? "No results match your search." : `No ${tab} yet.`}</p> : <div className="admin-records">
          {tab === "users" ? users.map(user => <article className="admin-record" key={user.id}>
            <div className="admin-record-content"><div className="admin-record-title"><strong>{user.nickname}</strong><span className={`admin-badge ${user.bannedAt ? "banned" : ""}`}>{user.bannedAt ? "Banned" : user.role === "admin" ? "Admin" : "Member"}</span>{user.id === currentUserId && <span className="admin-badge">You</span>}</div><p>{user.email}</p><small>Joined {new Date(user.createdAt).toLocaleDateString()}{user.bannedAt ? ` · Banned ${new Date(user.bannedAt).toLocaleDateString()}` : ""}</small></div>
            <div className="admin-actions">{user.role !== "admin" && <button type="button" disabled={busy} className={user.bannedAt ? "" : "admin-danger"} onClick={() => void act("users/moderate", { userId: user.id, action: user.bannedAt ? "unban" : "ban" }, `${user.bannedAt ? "Unban" : "Ban"} ${user.nickname}?${user.bannedAt ? "" : " They will be signed out. Guest access is separate."}`)}>{user.bannedAt ? "Unban" : "Ban user"}</button>}<button type="button" disabled={busy} className="admin-danger" onClick={() => void act("messages/delete", { userId: user.id }, `Delete every message by ${user.nickname}? This cannot be undone.`)}>Delete messages</button></div>
          </article>) : messages.map(message => <article className="admin-record" key={message.id}>
            <div className="admin-record-content"><div className="admin-record-title"><strong>{message.user}</strong><span className="admin-badge">{message.messageType || "text"}</span></div><small>{new Date(message.timestamp).toLocaleString()}</small><p className="admin-message-text">{message.content}</p></div>
            <div className="admin-actions"><button type="button" disabled={busy} className="admin-danger" onClick={() => void act("messages/delete", { id: message.id }, `Delete this message by ${message.user}? This cannot be undone.`)}>Delete</button></div>
          </article>)}
        </div>}
        <div className="admin-pagination"><span>{total ? `${offset + 1}–${Math.min(offset + 50, total)} of ${total}` : "0 results"}</span><div><button type="button" disabled={busy || offset === 0} onClick={() => setOffset(value => Math.max(0, value - 50))}>Previous</button><button type="button" disabled={busy || offset + 50 >= total} onClick={() => setOffset(value => value + 50)}>Next</button></div></div>
      </>}
      <section className="admin-cleanup" aria-labelledby="admin-cleanup-title"><h3 id="admin-cleanup-title">Chat history</h3><p>Remove old messages or start a fresh conversation. Accounts stay intact.</p><div className="admin-cleanup-actions"><label>Older than<select value={hours} onChange={event => setHours(event.target.value)}><option value="1">1 hour</option><option value="24">24 hours</option><option value="168">7 days</option><option value="720">30 days</option></select></label><button type="button" disabled={busy} onClick={() => void act("messages/delete", { hours: Number(hours) }, `Delete messages older than ${hours} hours? This cannot be undone.`)}>Delete older messages</button><button type="button" className="admin-danger" disabled={busy} onClick={() => void act("messages/delete", { clearAll: true }, "Clear the entire chat history for everyone? This cannot be undone.")}>Clear all messages</button></div></section>
      {busy && <p role="status">Applying changes…</p>}
    </div>
  </dialog>;
}
