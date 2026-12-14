"use client";

import { useEffect, useRef, useState } from "react";
import RemoteDesktopSurface, { type RemoteDesktopInput } from "@/components/remote-desktop/RemoteDesktopSurface";
import { RemoteDesktopWebRTCClient } from "@/lib/remote-desktop/webrtc-client";
import { createGatewaySignalExchange } from "@/lib/remote-desktop/gateway-signaling";
import FileManager from "@/components/files/FileManager";

type User = { id: string; email: string; displayName: string };
type Machine = { id: string; name: string; operatingSystem: string; cpuCores: number; memoryGb: number; storageGb: number; gpuClass: string | null; status: string; createdAt?: string; updatedAt?: string };
type AccountSession = { id: string; createdAt: string; expiresAt: string; current: boolean };
type UsageRecord = { id: string; machineId: string; measuredAt: string; cpuSeconds: number; gpuSeconds: number; storageGbHours: number; amountMinor: number; currency: string; source: string };

const statusText: Record<string, string> = {
  DRAFT: "कॉन्फ़िगरेशन सुरक्षित", QUEUED: "कतार में", PROVISIONING: "सर्वर तैयार हो रहा है",
  STARTING: "शुरू हो रहा है", READY: "तैयार", CONNECTED: "कनेक्टेड",
  STOPPING: "बंद हो रहा है", STOPPED: "बंद", FAILED: "त्रुटि"
};

function formatUsageAmount(amountMinor: number, currency: string) {
  const amount = (amountMinor / 100).toFixed(2);
  return currency === "INR" ? "INR " + amount : (currency || "INR") + " " + amount;
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [machinesLoading, setMachinesLoading] = useState(false);
  const [machineSearch, setMachineSearch] = useState("");
  const [machineStatusFilter, setMachineStatusFilter] = useState("ALL");
  const [machineOsFilter, setMachineOsFilter] = useState("ALL");
  const [machineSort, setMachineSort] = useState("newest");
  const [expandedMachineId, setExpandedMachineId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([]);
  const [usageTotal, setUsageTotal] = useState({ amountMinor: 0, currency: "INR" });
  const [usageNote, setUsageNote] = useState("");
  const [usageLoading, setUsageLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "register">("register");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("मेरा क्लाउड कंप्यूटर");
  const [os, setOs] = useState("UBUNTU");
  const [cpu, setCpu] = useState(4);
  const [ram, setRam] = useState(8);
  const [storage, setStorage] = useState(80);
  const [gpu, setGpu] = useState("NONE");
  const [remoteMachine, setRemoteMachine] = useState<{ id: string; name: string } | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [remoteInputReady, setRemoteInputReady] = useState(false);
  const [remoteSessionExpiresAt, setRemoteSessionExpiresAt] = useState<string | null>(null);
  const [remoteExpiresAt, setRemoteExpiresAt] = useState<string | null>(null);
  const remoteClient = useRef<RemoteDesktopWebRTCClient | null>(null);
  const remoteSessionId = useRef<string | null>(null);
  const remoteMachineId = useRef<string | null>(null);
  const remoteExpiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteConnectAttempt = useRef(0);

  async function loadMachines() {
    setMachinesLoading(true);
    try {
      const res = await fetch("/api/machines", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "कंप्यूटर सूची लोड नहीं हो सकी।");
      if (!Array.isArray(data.machines)) throw new Error("सर्वर से कंप्यूटर सूची का सही उत्तर नहीं मिला।");
      setMachines(data.machines);
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "कंप्यूटर सूची लोड नहीं हो सकी।");
      return false;
    } finally {
      setMachinesLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/auth/me").then(async r => {
      if (r.ok) { const d = await r.json(); setUser(d.user); }
    }).catch(() => undefined);
  }, []);

  async function loadSessions() {
    const res = await fetch("/api/auth/sessions");
    if (res.ok) { const data = await res.json(); setSessions(data.sessions); }
  }

  async function loadUsage() {
    setUsageLoading(true);
    try {
      const res = await fetch("/api/usage", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "उपयोग रिकॉर्ड लोड नहीं हो सके।");
      if (!Array.isArray(data.records) || !data.total) throw new Error("उपयोग डेटा का उत्तर सही नहीं है।");
      setUsageRecords(data.records);
      setUsageTotal(data.total);
      setUsageNote(data.note || "");
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "उपयोग रिकॉर्ड लोड नहीं हो सके।");
      return false;
    } finally { setUsageLoading(false); }
  }

  async function saveProfile() {
    setAccountBusy(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: profileName })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "प्रोफाइल अपडेट नहीं हुई।");
      setUser(data.user);
      setMessage(data.message);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "नेटवर्क त्रुटि।");
    } finally { setAccountBusy(false); }
  }

  async function changePassword() {
    setAccountBusy(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "पासवर्ड नहीं बदला जा सका।");
      setCurrentPassword("");
      setNewPassword("");
      setMessage(data.message);
      await loadSessions();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "नेटवर्क त्रुटि।");
    } finally { setAccountBusy(false); }
  }

  async function revokeOtherSessions() {
    setSecurityBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/auth/sessions", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "अन्य सत्र बंद नहीं हो सके।");
      setMessage(data.message);
      await loadSessions();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "नेटवर्क त्रुटि।");
    } finally {
      setSecurityBusy(false);
    }
  }

  useEffect(() => {
    if (user) {
      setProfileName(user.displayName);
      loadMachines();
      loadSessions();
      loadUsage();
    } else {
      setSessions([]);
      setUsageRecords([]);
      setUsageTotal({ amountMinor: 0, currency: "INR" });
      setUsageNote("");
      setProfileName("");
    }
  }, [user]);

  async function submitAuth(form: FormData) {
    setBusy(true); setMessage("");
    const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
    const body = mode === "register"
      ? { displayName: form.get("displayName"), email: form.get("email"), password: form.get("password") }
      : { email: form.get("email"), password: form.get("password") };
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "अनुरोध पूरा नहीं हुआ");
      setUser(data.user); setMessage("आपका खाता तैयार है।");
    } catch (e) { setMessage(e instanceof Error ? e.message : "कुछ गलत हुआ।"); }
    finally { setBusy(false); }
  }

  async function logout() {
    if (remoteMachine) await disconnectRemoteDesktop();
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null); setMachines([]); setSessions([]); setMessage("आप लॉग आउट हो गए हैं।");
  }

  async function saveMachine() {
    setBusy(true); setMessage("");
    try {
      const endpoint = editingId ? "/api/machines/" + editingId : "/api/machines";
      const res = await fetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, operatingSystem: os, cpuCores: cpu, memoryGb: ram, storageGb: storage, gpuClass: gpu })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "कॉन्फ़िगरेशन सेव नहीं हुआ");
      setShowForm(false); setEditingId(null); setMessage(data.message); await loadMachines();
    } catch (e) { setMessage(e instanceof Error ? e.message : "कुछ गलत हुआ।"); }
    finally { setBusy(false); }
  }

  async function startMachine(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/machines/${id}/start`, { method: "POST" });
      const data = await res.json();
      setMessage(data.error || data.message || "अनुरोध पूरा नहीं हुआ");
      if (res.ok) await loadMachines();
    } catch { setMessage("नेटवर्क त्रुटि।"); }
    finally { setBusy(false); }
  }

  async function disconnectRemoteDesktop() {
    remoteConnectAttempt.current += 1;
    const client = remoteClient.current;
    const sessionId = remoteSessionId.current;
    const machineId = remoteMachineId.current ?? remoteMachine?.id ?? null;
    if (remoteExpiryTimer.current) clearTimeout(remoteExpiryTimer.current);
    remoteExpiryTimer.current = null;
    remoteClient.current = null;
    remoteSessionId.current = null;
    remoteMachineId.current = null;
    setRemoteExpiresAt(null);
    client?.close();
    setRemoteStream(null);
    setRemoteConnected(false);
    setRemoteInputReady(false);
    setRemoteMachine(null);
    setRemoteSessionExpiresAt(null);
    setBusy(false);
    if (machineId && sessionId) {
      try {
        const response = await fetch(`/api/machines/${machineId}/disconnect`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId })
        });
        if (!response.ok) setMessage("ब्राउज़र कनेक्शन बंद हुआ, लेकिन गेटवे सत्र रद्द नहीं हो सका। वह अधिकतम निर्धारित समय में समाप्त होगा।");
      } catch {
        setMessage("ब्राउज़र कनेक्शन बंद हुआ; गेटवे से सत्र रद्द करने की पुष्टि नहीं मिली।");
      }
    }
  }

  function handleRemoteInput(input: RemoteDesktopInput): boolean {
    return remoteClient.current?.sendInput(input as Parameters<RemoteDesktopWebRTCClient["sendInput"]>[0]) ?? false;
  }

  async function connectMachine(id: string) {
    setBusy(true);
    setMessage("");
    let attempt = 0;
    let acquiredSessionId: string | null = null;
    try {
      if (remoteClient.current || remoteSessionId.current) await disconnectRemoteDesktop();
      setBusy(true);
      attempt = ++remoteConnectAttempt.current;
      const res = await fetch(`/api/machines/${id}/connect`, { method: "POST", cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "वास्तविक रिमोट सत्र नहीं बन सका।");
      const session = data.session as {
        sessionId: string; gatewayUrl: string; accessToken: string;
        protocol: "WEBRTC" | "WEBSOCKET"; expiresAt: string; iceServers?: RTCIceServer[];
      } | undefined;
      if (!session || typeof session.sessionId !== "string" || !session.sessionId || typeof session.expiresAt !== "string") {
        throw new Error("गेटवे ने वैध सत्र विवरण नहीं लौटाया।");
      }
      acquiredSessionId = session.sessionId;
      const revokeAcquiredSession = async () => {
        await fetch(`/api/machines/${id}/disconnect`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: session.sessionId }), keepalive: true
        }).catch(() => undefined);
      };
      if (attempt !== remoteConnectAttempt.current) {
        await revokeAcquiredSession();
        return;
      }
      const expiryTime = Date.parse(session.expiresAt);
      if (!Number.isFinite(expiryTime) || expiryTime <= Date.now()) {
        await revokeAcquiredSession();
        acquiredSessionId = null;
        throw new Error("गेटवे सत्र की समय-सीमा गलत या समाप्त है। कृपया फिर प्रयास करें।");
      }
      if (session.protocol !== "WEBRTC") {
        await revokeAcquiredSession();
        acquiredSessionId = null;
        throw new Error("इस गेटवे का WebSocket डेस्कटॉप ट्रांसपोर्ट अभी इस ब्राउज़र में एकीकृत नहीं है। कोई नकली स्क्रीन नहीं दिखाई जाएगी।");
      }
      const machine = machines.find(item => item.id === id);
      if (!machine) {
        await revokeAcquiredSession();
        acquiredSessionId = null;
        throw new Error("कंप्यूटर की जानकारी उपलब्ध नहीं है।");
      }
      remoteSessionId.current = session.sessionId;
      remoteMachineId.current = id;
      setRemoteSessionExpiresAt(session.expiresAt);
      setRemoteMachine({ id, name: machine.name });
      setRemoteExpiresAt(session.expiresAt);
      setRemoteStream(null);
      setRemoteConnected(false);
      setRemoteInputReady(false);
      const client = await RemoteDesktopWebRTCClient.connect({
        exchangeSignal: createGatewaySignalExchange(session.gatewayUrl, session.accessToken),
        iceServers: session.iceServers,
        onStream: stream => {
          if (attempt === remoteConnectAttempt.current) setRemoteStream(stream);
        },
        onInputChannelState: state => {
          if (attempt === remoteConnectAttempt.current) setRemoteInputReady(state === "open");
        },
        onConnectionState: state => {
          if (attempt !== remoteConnectAttempt.current) return;
          setRemoteConnected(state === "connected");
          if (state === "failed" || state === "closed" || state === "disconnected") {
            setRemoteStream(null);
            setRemoteInputReady(false);
            setMessage(state === "disconnected"
              ? "रिमोट कनेक्शन टूट गया है। नया सत्र लेकर फिर कनेक्ट करें।"
              : "रिमोट डेस्कटॉप कनेक्शन समाप्त हो गया।");
          }
        }
      });
      if (attempt !== remoteConnectAttempt.current) {
        client.close();
        await revokeAcquiredSession();
        acquiredSessionId = null;
        return;
      }
      remoteClient.current = client;
      if (Date.now() >= expiryTime) {
        await disconnectRemoteDesktop();
        acquiredSessionId = null;
        throw new Error("रिमोट सत्र कनेक्शन बनते समय समाप्त हो गया। फिर से कनेक्ट करें।");
      }
      setMessage("गेटवे से WebRTC कनेक्शन स्थापित हो गया। वास्तविक स्क्रीन स्ट्रीम की प्रतीक्षा है।");
    } catch (e) {
      if (attempt !== 0 && attempt === remoteConnectAttempt.current) {
        const sessionId = remoteSessionId.current;
        const machineId = remoteMachineId.current;
        remoteSessionId.current = null;
        remoteMachineId.current = null;
        remoteClient.current?.close();
        remoteClient.current = null;
        if (remoteExpiryTimer.current) clearTimeout(remoteExpiryTimer.current);
        remoteExpiryTimer.current = null;
        setRemoteExpiresAt(null);
        setRemoteMachine(null);
        setRemoteStream(null);
        setRemoteConnected(false);
        setRemoteInputReady(false);
        setRemoteSessionExpiresAt(null);
        if (sessionId && machineId) {
          await fetch(`/api/machines/${machineId}/disconnect`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }), keepalive: true
          }).catch(() => undefined);
        } else if (acquiredSessionId) {
          await fetch(`/api/machines/${id}/disconnect`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: acquiredSessionId }), keepalive: true
          }).catch(() => undefined);
        }
        setMessage(e instanceof Error ? e.message : "रिमोट डेस्कटॉप कनेक्शन विफल हुआ।");
      }
    } finally {
      if (attempt === remoteConnectAttempt.current) setBusy(false);
    }
  }

  useEffect(() => {
    const closeAndRevoke = () => {
      remoteConnectAttempt.current += 1;
      const machineId = remoteMachineId.current;
      const sessionId = remoteSessionId.current;
      remoteClient.current?.close();
      remoteClient.current = null;
      remoteSessionId.current = null;
      remoteMachineId.current = null;
      if (remoteExpiryTimer.current) clearTimeout(remoteExpiryTimer.current);
      remoteExpiryTimer.current = null;
      if (machineId && sessionId) {
        void fetch(`/api/machines/${machineId}/disconnect`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }), keepalive: true
        }).catch(() => undefined);
      }
    };
    window.addEventListener("pagehide", closeAndRevoke);
    return () => {
      window.removeEventListener("pagehide", closeAndRevoke);
      closeAndRevoke();
    };
  }, []);

  useEffect(() => {
    if (!remoteSessionExpiresAt) return;
    const remaining = Date.parse(remoteSessionExpiresAt) - Date.now();
    const expireSession = () => {
      void disconnectRemoteDesktop().finally(() => {
        setMessage("रिमोट डेस्कटॉप सत्र की समय-सीमा पूरी हो गई। सुरक्षा के लिए कनेक्शन बंद किया गया है। फिर से कनेक्ट करके नया सत्र लें।");
      });
    };
    if (!Number.isFinite(remaining) || remaining <= 0) {
      expireSession();
      return;
    }
    const timer = window.setTimeout(expireSession, remaining);
    return () => window.clearTimeout(timer);
  }, [remoteSessionExpiresAt]);

  const normalizedMachineSearch = machineSearch.trim().toLocaleLowerCase();
  const visibleMachines = machines
    .filter(machine => machineStatusFilter === "ALL" || machine.status === machineStatusFilter)
    .filter(machine => machineOsFilter === "ALL" || machine.operatingSystem === machineOsFilter)
    .filter(machine => !normalizedMachineSearch || [machine.name, machine.operatingSystem, machine.status, machine.gpuClass || ""].some(value => value.toLocaleLowerCase().includes(normalizedMachineSearch)))
    .sort((a, b) => {
      if (machineSort === "name") return a.name.localeCompare(b.name, "hi");
      if (machineSort === "oldest") return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      if (machineSort === "cpu") return b.cpuCores - a.cpuCores;
      if (machineSort === "ram") return b.memoryGb - a.memoryGb;
      if (machineSort === "storage") return b.storageGb - a.storageGb;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  const readyMachineCount = machines.filter(machine => machine.status === "READY" || machine.status === "CONNECTED").length;
  const stoppedMachineCount = machines.filter(machine => machine.status === "STOPPED" || machine.status === "DRAFT").length;
  const failedMachineCount = machines.filter(machine => machine.status === "FAILED").length;

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">C</span><span>CloudLink <b>PC</b></span></a>
        <div className="top-actions"><span className="secure-label">● सुरक्षित क्लाउड वर्कस्पेस</span>{user && <button className="button ghost small" onClick={logout}>लॉग आउट</button>}</div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse" /> CLOUD COMPUTING WORKSPACE</div>
          <h1>आपका कंप्यूटर।<br /><em>क्लाउड में।</em></h1>
          <p>मोबाइल, टैबलेट या लैपटॉप के ब्राउज़र से अपने क्लाउड कंप्यूटर को इस्तेमाल करने का एक सुरक्षित स्थान।</p>
          <div className="hero-points"><span>✓ अपना डेटा</span><span>✓ अपनी मशीन</span><span>✓ पारदर्शी उपयोग</span></div>
        </div>
        <div className="visual-card">
          <div className="visual-top"><span>WORKSPACE OVERVIEW</span><span className="live-dot">● PLATFORM</span></div>
          <div className="screen-graphic"><div className="screen-glow" /><div className="screen-window"><div className="window-dots">● ● ●</div><div className="terminal-line">cloudlink@workspace:~$</div><div className="terminal-line muted">Your cloud workspace starts here.</div><div className="terminal-cursor">_</div></div></div>
          <div className="visual-foot"><span>REMOTE WORKSPACE</span><span>SECURE BY DESIGN</span></div>
        </div>
      </section>

      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage("")} aria-label="बंद करें">×</button></div>}

      {!user ? (
        <section className="auth-panel">
          <div className="section-heading"><div><div className="eyebrow">GET STARTED</div><h2>{mode === "register" ? "अपना खाता बनाएँ" : "अपने खाते में लॉगिन करें"}</h2></div><div className="auth-switch"><button className={mode === "register" ? "selected" : ""} onClick={() => setMode("register")}>नया खाता</button><button className={mode === "login" ? "selected" : ""} onClick={() => setMode("login")}>लॉगिन</button></div></div>
          <form action={submitAuth} className="auth-form">
            {mode === "register" && <label>आपका नाम<input name="displayName" required minLength={2} maxLength={60} placeholder="पूरा नाम" /></label>}
            <label>ईमेल पता<input name="email" type="email" required placeholder="name@example.com" /></label>
            <label>पासवर्ड<input name="password" type="password" required minLength={mode === "register" ? 10 : 1} placeholder={mode === "register" ? "कम से कम 10 अक्षर" : "अपना पासवर्ड"} /></label>
            <button className="button primary" disabled={busy}>{busy ? "कृपया प्रतीक्षा करें…" : mode === "register" ? "खाता बनाएँ" : "लॉगिन करें"} <span>→</span></button>
          </form>
          <p className="fine-print">पासवर्ड सुरक्षित रूप से hash करके संग्रहित किया जाता है। अपना पासवर्ड किसी के साथ साझा न करें।</p>
        </section>
      ) : (
        <section className="dashboard">
          <div className="section-heading"><div><div className="eyebrow">YOUR CONTROL CENTER</div><h2>नमस्ते, {user.displayName}</h2><p className="subheading">आपका क्लाउड वर्कस्पेस यहाँ से प्रबंधित होगा।</p></div><button className="button primary" onClick={() => setShowForm(v => !v)}>＋ नया कंप्यूटर</button></div>
          <div className="status-banner"><span className="status-icon">i</span><div><b>क्लाउड सर्वर अभी कनेक्ट नहीं है</b><p>आप खाता और कंप्यूटर कॉन्फ़िगरेशन तैयार कर सकते हैं। वास्तविक मशीन शुरू करने की सुविधा सर्वर प्रदाता जुड़ने के बाद उपलब्ध होगी। अभी कोई सर्वर शुल्क नहीं लग रहा है।</p></div><span className="status-pill">SETUP PHASE</span></div>
          {remoteMachine && <RemoteDesktopSurface
            title={remoteMachine.name}
            connected={remoteConnected}
            inputReady={remoteInputReady}
            stream={remoteStream}
            onInput={handleRemoteInput}
            onDisconnect={disconnectRemoteDesktop}
            onReconnect={() => connectMachine(remoteMachine.id)}
            reconnecting={busy}
            sessionExpiresAt={remoteExpiresAt}
          />}
          <FileManager />
          <section className="account-panel">
            <div className="security-heading"><div><div className="eyebrow">ACCOUNT PROFILE</div><h3>प्रोफाइल और पासवर्ड</h3><p>अपना नाम अपडेट करें और जरूरत पड़ने पर पासवर्ड बदलें।</p></div></div>
            <form className="account-form" onSubmit={e => { e.preventDefault(); saveProfile(); }}>
              <label>आपका नाम<input value={profileName} onChange={e => setProfileName(e.target.value)} minLength={2} maxLength={60} required /></label>
              <label>ईमेल पता<input value={user.email} readOnly /></label>
              <button className="button secondary small" type="submit" disabled={accountBusy || profileName.trim() === user.displayName}>प्रोफाइल सुरक्षित करें</button>
            </form>
            <div className="account-form password-form">
              <label>वर्तमान पासवर्ड<input type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} /></label>
              <label>नया पासवर्ड (कम से कम 10 अक्षर)<input type="password" autoComplete="new-password" minLength={10} maxLength={128} value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label>
              <button className="button secondary small" onClick={changePassword} disabled={accountBusy || !currentPassword || newPassword.length < 10}>पासवर्ड बदलें</button>
              <p className="fine-print">पासवर्ड बदलने पर इस डिवाइस का लॉगिन चालू रहेगा और अन्य सभी डिवाइसों से लॉगआउट हो जाएगा।</p>
            </div>
          </section>
          <section className="usage-panel">
            <div className="security-heading"><div><div className="eyebrow">VERIFIED RESOURCE METERING</div><h3>कंप्यूटर उपयोग और खर्च</h3><p>यहाँ केवल क्लाउड प्रदाता से प्राप्त वास्तविक उपयोग रिकॉर्ड दिखेंगे।</p></div><button className="button ghost small" onClick={loadUsage} disabled={usageLoading}>{usageLoading ? "अपडेट हो रहा है…" : "↻ उपयोग अपडेट करें"}</button></div>
            <div className="usage-total"><span>रिकॉर्ड किए गए कुल शुल्क</span><strong>{formatUsageAmount(usageTotal.amountMinor, usageTotal.currency)}</strong></div>
            {usageRecords.length === 0 ? <div className="usage-empty"><b>अभी कोई उपयोग रिकॉर्ड नहीं है</b><p>जब वास्तविक क्लाउड प्रदाता जुड़ेगा और सत्यापित उपयोग डेटा देगा, तभी यहाँ उपयोग और शुल्क दिखाई देंगे। अभी कोई अनुमानित बिल नहीं बनाया गया है।</p></div> : <div className="usage-table-wrap"><table className="usage-table"><thead><tr><th>समय</th><th>CPU</th><th>GPU</th><th>स्टोरेज</th><th>शुल्क</th></tr></thead><tbody>{usageRecords.map(record => <tr key={record.id}><td>{new Date(record.measuredAt).toLocaleString("hi-IN")}</td><td>{record.cpuSeconds} सेकंड</td><td>{record.gpuSeconds} सेकंड</td><td>{record.storageGbHours.toFixed(2)} GB-घंटे</td><td>{formatUsageAmount(record.amountMinor, record.currency)}</td></tr>)}</tbody></table></div>}
            {usageNote && <p className="fine-print">{usageNote}</p>}
          </section>
          <section className="security-panel">
            <div className="security-heading"><div><div className="eyebrow">ACCOUNT SECURITY</div><h3>लॉगिन किए गए डिवाइस</h3><p>यहाँ आपके खाते के सक्रिय लॉगिन सत्र दिखाई देते हैं।</p></div><span className="session-count">{sessions.length} सक्रिय</span></div>
            {sessions.length === 0 ? <p className="fine-print">सत्रों की जानकारी लोड हो रही है या उपलब्ध नहीं है।</p> : <div className="session-list">{sessions.map(session => <div className="session-item" key={session.id}><span className="session-device">▣</span><div className="session-details"><b>{session.current ? "यह वर्तमान डिवाइस है" : "अन्य डिवाइस / ब्राउज़र"}</b><span>लॉगिन: {new Date(session.createdAt).toLocaleString("hi-IN")}</span><span>समाप्ति: {new Date(session.expiresAt).toLocaleString("hi-IN")}</span></div>{session.current && <span className="current-session">वर्तमान</span>}</div>)}</div>}
            <button className="button secondary small" onClick={revokeOtherSessions} disabled={securityBusy || sessions.filter(session => !session.current).length === 0}>{securityBusy ? "कृपया प्रतीक्षा करें…" : "अन्य सभी डिवाइसों से लॉगआउट करें"}</button>
            <p className="fine-print">इससे केवल दूसरे लॉगिन सत्र बंद होंगे। यह डिवाइस लॉगिन रहेगा।</p>
          </section>
          {showForm && <div className="config-panel"><div className="section-heading"><div><div className="eyebrow">MACHINE CONFIGURATION</div><h3>{editingId ? "कंप्यूटर की सेटिंग बदलें" : "कंप्यूटर की सेटिंग चुनें"}</h3></div><button className="icon-button" onClick={() => { setShowForm(false); setEditingId(null); }}>×</button></div>
            <div className="config-grid">
              <label>कंप्यूटर का नाम<input value={name} onChange={e => setName(e.target.value)} maxLength={60} /></label>
              <label>ऑपरेटिंग सिस्टम<select value={os} onChange={e => setOs(e.target.value)}><option value="UBUNTU">Ubuntu Linux</option><option value="DEBIAN">Debian Linux</option><option value="WINDOWS">Windows (प्रदाता/लाइसेंस उपलब्ध होने पर)</option></select></label>
              <label>CPU कोर<select value={cpu} onChange={e => setCpu(Number(e.target.value))}>{[1,2,4,8,16,32,64].map(n => <option key={n} value={n}>{n} कोर</option>)}</select></label>
              <label>RAM<select value={ram} onChange={e => setRam(Number(e.target.value))}>{[1,2,4,8,16,32,64,128,256,512].map(n => <option key={n} value={n}>{n} GB</option>)}</select></label>
              <label>स्टोरेज<select value={storage} onChange={e => setStorage(Number(e.target.value))}>{[20,40,80,120,250,500,1000,2000,4000].map(n => <option key={n} value={n}>{n} GB</option>)}</select></label>
              <label>GPU विकल्प<select value={gpu} onChange={e => setGpu(e.target.value)}><option value="NONE">GPU नहीं</option><option value="GPU_STANDARD">Standard GPU (बाद में उपलब्ध)</option><option value="GPU_HIGH">High-performance GPU (बाद में उपलब्ध)</option></select></label>
            </div>
            <p className="fine-print">ये आपकी पसंद की कॉन्फ़िगरेशन है, उपलब्ध सर्वर क्षमता या वास्तविक आवंटित संसाधन नहीं।</p>
            <button className="button primary" onClick={saveMachine} disabled={busy}>{editingId ? "बदलाव सुरक्षित करें" : "कॉन्फ़िगरेशन सुरक्षित करें"}</button>
          </div>}
          <div className="machine-heading"><h3>आपके कंप्यूटर</h3><div className="machine-list-tools"><span>{machines.length} कॉन्फ़िगरेशन</span><button className="button ghost small" onClick={loadMachines} disabled={machinesLoading}>{machinesLoading ? "अपडेट हो रहा है…" : "↻ सूची अपडेट करें"}</button></div></div>
          {machines.length > 0 && <><div className="machine-summary"><span>कुल <b>{machines.length}</b></span><span>तैयार <b>{readyMachineCount}</b></span><span>बंद / ड्राफ्ट <b>{stoppedMachineCount}</b></span><span>त्रुटि <b>{failedMachineCount}</b></span></div><div className="machine-filters"><label>कंप्यूटर खोजें<input value={machineSearch} onChange={e => setMachineSearch(e.target.value)} placeholder="नाम, OS या स्थिति" /></label><label>ऑपरेटिंग सिस्टम<select value={machineOsFilter} onChange={e => setMachineOsFilter(e.target.value)}><option value="ALL">सभी OS</option><option value="UBUNTU">Ubuntu</option><option value="DEBIAN">Debian</option><option value="WINDOWS">Windows</option></select></label><label>स्थिति<select value={machineStatusFilter} onChange={e => setMachineStatusFilter(e.target.value)}><option value="ALL">सभी स्थितियाँ</option>{Object.entries(statusText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>क्रम<select value={machineSort} onChange={e => setMachineSort(e.target.value)}><option value="newest">नए पहले</option><option value="oldest">पुराने पहले</option><option value="name">नाम के अनुसार</option><option value="cpu">सबसे अधिक CPU</option><option value="ram">सबसे अधिक RAM</option><option value="storage">सबसे अधिक स्टोरेज</option></select></label><button className="button ghost small" onClick={() => { setMachineSearch(""); setMachineStatusFilter("ALL"); setMachineOsFilter("ALL"); setMachineSort("newest"); }}>फ़िल्टर साफ़ करें</button></div></>}
          {machines.length === 0 ? <div className="empty-state"><div className="empty-icon">▣</div><h3>अभी कोई कंप्यूटर कॉन्फ़िगर नहीं है</h3><p>अपनी जरूरत के अनुसार CPU, RAM, स्टोरेज और ऑपरेटिंग सिस्टम चुनकर शुरुआत करें।</p><button className="button secondary" onClick={() => setShowForm(true)}>पहला कंप्यूटर बनाएँ</button></div> :
            <>{visibleMachines.length === 0 ? <div className="empty-state"><h3>कोई मेल खाता कंप्यूटर नहीं मिला</h3><p>खोज शब्द या स्थिति फ़िल्टर बदलकर देखें।</p><button className="button secondary" onClick={() => { setMachineSearch(""); setMachineStatusFilter("ALL"); setMachineOsFilter("ALL"); }}>फ़िल्टर साफ़ करें</button></div> : <div className="machine-list">{visibleMachines.map(m => <article className="machine-card" key={m.id}><div className="machine-symbol">▣</div><div className="machine-info"><h3>{m.name}</h3><p>{m.operatingSystem} · {m.cpuCores} CPU · {m.memoryGb} GB RAM · {m.storageGb} GB Disk</p><span className="machine-state">{statusText[m.status] || m.status}</span>{m.updatedAt && <span className="machine-updated">अंतिम अपडेट: {new Date(m.updatedAt).toLocaleString("hi-IN")}</span>}</div><div className="machine-actions"><button className="button ghost small" onClick={() => setExpandedMachineId(current => current === m.id ? null : m.id)} aria-expanded={expandedMachineId === m.id}>{expandedMachineId === m.id ? "विवरण छिपाएँ" : "विवरण"}</button>
              <button className="button secondary small" onClick={() => { setEditingId(m.id); setName(m.name); setOs(m.operatingSystem); setCpu(m.cpuCores); setRam(m.memoryGb); setStorage(m.storageGb); setGpu(m.gpuClass || "NONE"); setShowForm(true); }} disabled={busy || !["DRAFT", "STOPPED", "FAILED"].includes(m.status)}>बदलें</button>
              <button className="button ghost small" onClick={async () => { setBusy(true); try { const r = await fetch("/api/machines/" + m.id + "/duplicate", { method: "POST" }); const d = await r.json(); if (!r.ok) throw new Error(d.error || "कॉपी नहीं बन सकी।"); setMessage(d.message || "नई कॉन्फ़िगरेशन कॉपी बन गई।"); await loadMachines(); } catch (e) { setMessage(e instanceof Error ? e.message : "कॉपी नहीं बन सकी।"); } finally { setBusy(false); } }} disabled={busy}>कॉपी बनाएँ</button>
              <button className="button ghost small" onClick={async () => { if (!window.confirm("क्या आप यह सेव की गई कॉन्फ़िगरेशन हटाना चाहते हैं?")) return; setBusy(true); try { const r = await fetch("/api/machines/" + m.id, { method: "DELETE" }); const d = await r.json(); if (!r.ok) throw new Error(d.error || "हटाया नहीं जा सका।"); setMessage("कॉन्फ़िगरेशन हटा दी गई है।"); await loadMachines(); } catch (e) { setMessage(e instanceof Error ? e.message : "नेटवर्क त्रुटि।"); } finally { setBusy(false); } }} disabled={busy || !["DRAFT", "STOPPED", "FAILED"].includes(m.status)}>हटाएँ</button>
              <button className="button secondary small" onClick={() => startMachine(m.id)} disabled={busy || m.status === "CONNECTED"}>शुरू करें</button>
              <button className="button primary small" onClick={() => connectMachine(m.id)} disabled={busy || !["READY", "CONNECTED"].includes(m.status)}>डेस्कटॉप खोलें</button>
            </div>{expandedMachineId === m.id && <div className="machine-details"><div><span>कॉन्फ़िगरेशन ID</span><code>{m.id}</code><button className="button ghost small" onClick={async () => { try { await navigator.clipboard.writeText(m.id); setMessage("कंप्यूटर ID कॉपी हो गई।"); } catch { setMessage("कॉपी नहीं हो सका। इस डिवाइस के ब्राउज़र में clipboard अनुमति उपलब्ध नहीं है।"); } }}>ID कॉपी करें</button></div><div><span>ऑपरेटिंग सिस्टम</span><b>{m.operatingSystem}</b></div><div><span>CPU</span><b>{m.cpuCores} कोर</b></div><div><span>RAM</span><b>{m.memoryGb} GB</b></div><div><span>स्टोरेज</span><b>{m.storageGb} GB</b></div><div><span>GPU विकल्प</span><b>{m.gpuClass || "कोई GPU नहीं"}</b></div><div><span>बनाया गया</span><b>{m.createdAt ? new Date(m.createdAt).toLocaleString("hi-IN") : "उपलब्ध नहीं"}</b></div><p>ये सेव की गई कॉन्फ़िगरेशन की जानकारी है, वास्तविक आवंटित सर्वर संसाधनों की पुष्टि नहीं।</p></div>}</article>)}</div>}</>
          <div className="dashboard-foot"><span>खाता: {user.email}</span><span>आपका डेटा आपके खाते से जुड़ा रहेगा।</span></div>
        </section>
      )}

      <footer><span>© {new Date().getFullYear()} CloudLink PC</span><span>वास्तविक संसाधन · स्पष्ट स्थिति · सुरक्षित पहुँच</span></footer>
    </main>
  );
}