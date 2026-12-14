"use client";

import { useCallback, useEffect, useState } from "react";

type Folder = { id: string; name: string; parentId: string | null; createdAt: string; updatedAt: string; _count?: { children: number } };
type Crumb = { id: string | null; name: string };
type WorkspaceFile = { id: string; originalName: string; mimeType: string; sizeBytes: string; createdAt: string };
type StorageSummary = { fileCount: number; totalBytes: string; metadataOnly: boolean };

function formatBytes(value: string) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "आकार अज्ञात";
  if (bytes < 1024) return bytes + " B";
  const units = ["KB", "MB", "GB", "TB"];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
  return size.toFixed(1) + " " + units[unit];
}

export default function FileManager() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [crumbs, setCrumbs] = useState<Crumb[]>([{ id: null, name: "मेरी फ़ाइलें" }]);
  const [name, setName] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [fileType, setFileType] = useState("all");
  const [storageSummary, setStorageSummary] = useState<StorageSummary | null>(null);
  const [matchingCount, setMatchingCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moveTargets, setMoveTargets] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const current = crumbs[crumbs.length - 1];

  const load = useCallback(async (parentId: string | null, search: string, type: string, append = false, offset = 0) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const folderQuery = parentId ? "?parentId=" + encodeURIComponent(parentId) : "";
      const fileParams = new URLSearchParams();
      if (parentId) fileParams.set("folderId", parentId);
      if (search) fileParams.set("q", search);
      if (type !== "all") fileParams.set("type", type);
      if (offset > 0) fileParams.set("offset", String(offset));
      const fileQuery = fileParams.toString() ? "?" + fileParams.toString() : "";
      const [folderResponse, fileResponse] = await Promise.all([
        fetch("/api/files/folders" + folderQuery, { cache: "no-store" }),
        fetch("/api/files" + fileQuery, { cache: "no-store" }),
      ]);
      const [folderData, fileData] = await Promise.all([folderResponse.json(), fileResponse.json()]);
      if (!folderResponse.ok) throw new Error(folderData.error || "फ़ोल्डर सूची नहीं खुल सकी।");
      if (!fileResponse.ok) throw new Error(fileData.error || "फ़ाइल सूची नहीं खुल सकी।");
      setFolders(Array.isArray(folderData.folders) ? folderData.folders : []);
      const nextFiles = Array.isArray(fileData.files) ? fileData.files : [];
      setFiles(previous => append ? [...previous, ...nextFiles] : nextFiles);
      setStorageSummary(fileData.storage ? {
        fileCount: Number(fileData.storage.fileCount || 0),
        totalBytes: String(fileData.storage.totalBytes || "0"),
        metadataOnly: Boolean(fileData.storage.metadataOnly),
      } : null);
      setMatchingCount(Number(fileData.pagination?.matchingCount || 0));
      setHasMore(Boolean(fileData.pagination?.hasMore));
      setMessage(fileData.storage?.message || folderData.storage?.message || "");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "सूची नहीं खुल सकी।");
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  }, []);

  useEffect(() => { void load(null, "", "all"); }, [load]);

  async function createFolder(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const response = await fetch("/api/files/folders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, parentId: current.id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "फ़ोल्डर नहीं बन सका।");
      setName("");
      setMessage(data.message);
      await load(current.id, activeSearch, fileType);
    } catch (error) { setMessage(error instanceof Error ? error.message : "फ़ोल्डर नहीं बन सका।"); }
    finally { setBusy(false); }
  }

  async function renameFolder(folder: Folder) {
    const nextName = window.prompt("नया फ़ोल्डर नाम", folder.name);
    if (nextName === null || nextName.trim() === folder.name) return;
    setBusy(true);
    try {
      const response = await fetch("/api/files/folders/" + folder.id, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "नाम नहीं बदला जा सका।");
      setMessage(data.message);
      await load(current.id, activeSearch, fileType);
    } catch (error) { setMessage(error instanceof Error ? error.message : "नाम नहीं बदला जा सका।"); }
    finally { setBusy(false); }
  }

  async function deleteFolder(folder: Folder) {
    if (!window.confirm('"' + folder.name + '" फ़ोल्डर हटाएँ? केवल खाली फ़ोल्डर हटेगा।')) return;
    setBusy(true);
    try {
      const response = await fetch("/api/files/folders/" + folder.id, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "फ़ोल्डर नहीं हटाया जा सका।");
      setMessage(data.message);
      await load(current.id, activeSearch, fileType);
    } catch (error) { setMessage(error instanceof Error ? error.message : "फ़ोल्डर नहीं हटाया जा सका।"); }
    finally { setBusy(false); }
  }

  async function updateFile(file: WorkspaceFile, changes: { originalName?: string; folderId?: string | null }) {
    setBusy(true);
    try {
      const response = await fetch("/api/files/" + encodeURIComponent(file.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "फ़ाइल अपडेट नहीं हो सकी।");
      setMessage(data.message);
      await load(current.id, activeSearch, fileType);
    } catch (error) { setMessage(error instanceof Error ? error.message : "फ़ाइल अपडेट नहीं हो सकी।"); }
    finally { setBusy(false); }
  }

  async function renameFile(file: WorkspaceFile) {
    const nextName = window.prompt("नया फ़ाइल नाम", file.originalName);
    if (nextName === null || nextName.trim() === file.originalName) return;
    await updateFile(file, { originalName: nextName });
  }

  async function deleteFile(file: WorkspaceFile) {
    if (!window.confirm('"' + file.originalName + '" का फ़ाइल रिकॉर्ड हटाएँ? स्टोरेज अभी जुड़ा नहीं है; यह केवल डेटाबेस मेटाडेटा हटाएगा।')) return;
    setBusy(true);
    try {
      const response = await fetch("/api/files/" + encodeURIComponent(file.id), { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "फ़ाइल रिकॉर्ड नहीं हटाया जा सका।");
      setMessage(data.message);
      await load(current.id, activeSearch, fileType);
    } catch (error) { setMessage(error instanceof Error ? error.message : "फ़ाइल रिकॉर्ड नहीं हटाया जा सका।"); }
    finally { setBusy(false); }
  }

  function applySearch(event: React.FormEvent) {
    event.preventDefault();
    const nextSearch = searchInput.trim().slice(0, 100);
    setActiveSearch(nextSearch);
    void load(current.id, nextSearch, fileType);
  }

  function changeType(nextType: string) {
    setFileType(nextType);
    void load(current.id, activeSearch, nextType);
  }

  function openFolder(folder: Folder) {
    setCrumbs(previous => [...previous, { id: folder.id, name: folder.name }]);
    void load(folder.id, activeSearch, fileType);
  }

  function goTo(index: number) {
    const next = crumbs.slice(0, index + 1);
    setCrumbs(next);
    void load(next[next.length - 1].id, activeSearch, fileType);
  }

  return (
    <section className="file-manager-panel">
      <div className="security-heading">
        <div><div className="eyebrow">CLOUD WORKSPACE STORAGE</div><h3>फ़ाइल मैनेजर</h3><p>अपने क्लाउड वर्कस्पेस के फ़ोल्डर और दर्ज फ़ाइलें व्यवस्थित करें।</p></div>
        <span className="session-count">सुरक्षित खाता</span>
      </div>
      {storageSummary && <div className="file-storage-summary" aria-label="दर्ज फ़ाइल मेटाडेटा का सारांश">
        <div><b>{storageSummary.fileCount}</b><span>दर्ज फ़ाइल रिकॉर्ड</span></div>
        <div><b>{formatBytes(storageSummary.totalBytes)}</b><span>दर्ज कुल आकार</span></div>
        <small>यह डेटाबेस मेटाडेटा का योग है, वास्तविक क्लाउड स्टोरेज उपयोग नहीं।</small>
      </div>}
      <nav className="file-breadcrumbs" aria-label="फ़ोल्डर पथ">
        {crumbs.map((crumb, index) => <span key={crumb.id || "root"}>
          {index > 0 && <span className="file-crumb-separator">/</span>}
          <button type="button" onClick={() => goTo(index)} disabled={busy || index === crumbs.length - 1}>{crumb.name}</button>
        </span>)}
      </nav>
      <form className="file-create-form" onSubmit={createFolder}>
        <label htmlFor="new-workspace-folder">नया फ़ोल्डर</label>
        <input id="new-workspace-folder" value={name} onChange={event => setName(event.target.value)} maxLength={80} placeholder="जैसे Documents" disabled={busy} />
        <button className="button primary small" type="submit" disabled={busy || !name.trim()}>फ़ोल्डर बनाएँ</button>
      </form>
      <form className="file-create-form file-search-form" onSubmit={applySearch}>
        <label htmlFor="workspace-file-search">फ़ाइल खोजें</label>
        <input id="workspace-file-search" value={searchInput} onChange={event => setSearchInput(event.target.value)} maxLength={100} placeholder="फ़ाइल के नाम से खोजें" disabled={busy} />
        <select aria-label="फ़ाइल प्रकार फ़िल्टर" value={fileType} onChange={event => changeType(event.target.value)} disabled={busy}>
          <option value="all">सभी प्रकार</option><option value="image">तस्वीरें</option><option value="video">वीडियो</option><option value="audio">ऑडियो</option><option value="document">दस्तावेज़</option><option value="other">अन्य</option>
        </select>
        <button className="button primary small" type="submit" disabled={busy}>खोजें</button>
        {(activeSearch || fileType !== "all") && <button className="button ghost small" type="button" disabled={busy} onClick={() => {
          setSearchInput(""); setActiveSearch(""); setFileType("all"); void load(current.id, "", "all");
        }}>साफ़ करें</button>}
      </form>
      {message && <p className="file-manager-note" aria-live="polite">{message}</p>}
      {!loading && <p className="file-manager-result-count">इस फ़ोल्डर में {matchingCount} मिलती हुई फ़ाइलें · {files.length} दिखाई गईं</p>}
      {loading ? <div className="file-empty-state">फ़ोल्डर और फ़ाइलें लोड हो रही हैं…</div> : folders.length === 0 && files.length === 0 ?
        <div className="file-empty-state"><b>{activeSearch || fileType !== "all" ? "कोई मिलती हुई फ़ाइल नहीं मिली" : "यह फ़ोल्डर अभी खाली है"}</b><span>ऊपर से नया फ़ोल्डर बनाएँ। वास्तविक फ़ाइल अपलोड/डाउनलोड storage provider जुड़ने के बाद सक्रिय होगा।</span></div> :
        <div className="file-folder-list">
          {folders.map(folder => <article className="file-folder-item" key={folder.id}>
            <button type="button" className="file-folder-open" onClick={() => openFolder(folder)} disabled={busy}><span className="file-folder-icon">▰</span><span><b>{folder.name}</b><small>{folder._count?.children ? folder._count.children + " अंदरूनी फ़ोल्डर" : "फ़ोल्डर"}</small></span></button>
            <div className="file-folder-actions"><button type="button" className="button ghost small" onClick={() => renameFolder(folder)} disabled={busy}>नाम बदलें</button><button type="button" className="button ghost small danger-text" onClick={() => deleteFolder(folder)} disabled={busy}>हटाएँ</button></div>
          </article>)}
          {files.map(file => <article className="file-folder-item" key={file.id}>
            <div className="file-folder-open"><span className="file-folder-icon">▤</span><span><b>{file.originalName}</b><small>{file.mimeType} · {formatBytes(file.sizeBytes)}</small></span></div>
            <div className="file-folder-actions">
              <span className="file-file-date">{new Date(file.createdAt).toLocaleDateString("hi-IN")}</span>
              <button type="button" className="button ghost small" onClick={() => renameFile(file)} disabled={busy}>नाम बदलें</button>
              <select aria-label={file.originalName + " का लक्ष्य फ़ोल्डर"} value={moveTargets[file.id] ?? ""} onChange={event => setMoveTargets(previous => ({ ...previous, [file.id]: event.target.value }))} disabled={busy}>
                <option value="">फ़ोल्डर चुनें</option>
                <option value="__root__">मुख्य फ़ोल्डर</option>
                {folders.filter(folder => folder.id !== current.id).map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
              <button type="button" className="button ghost small" onClick={() => {
                const target = moveTargets[file.id];
                if (target) void updateFile(file, { folderId: target === "__root__" ? null : target });
              }} disabled={busy || !moveTargets[file.id]}>मूव</button>
              <button type="button" className="button ghost small danger-text" onClick={() => deleteFile(file)} disabled={busy}>हटाएँ</button>
            </div>
          </article>)}
        </div>}
      {!loading && hasMore && <button type="button" className="button ghost small file-load-more" onClick={() => void load(current.id, activeSearch, fileType, true, files.length)} disabled={loadingMore || busy}>{loadingMore ? "और फ़ाइलें लोड हो रही हैं…" : "और फ़ाइलें लोड करें"}</button>}
      <div className="file-storage-status"><span className="file-status-dot" /> फ़ोल्डर/मेटाडेटा डेटाबेस · वास्तविक फ़ाइल स्टोरेज अभी कॉन्फ़िगर नहीं</div>
    </section>
  );
}
