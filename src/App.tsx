import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, Check, CheckCircle2, ChevronDown, ChevronRight, Clipboard,
  Copy, Download, FileSpreadsheet, Info, LoaderCircle, LockKeyhole,
  Search, ShieldCheck, Sparkles, Trash2, UploadCloud, X
} from "lucide-react";
import type { ValidationRecord } from "./types";
import { validateBatch } from "./validation/validate";
import { copyValid, exportCsv } from "./utils/export";

type FilterKey = "all" | "valid" | "invalid" | "review" | "duplicates" | "cin" | "llpin";

const SAMPLE = [
  "U74140DL2020PTC123456",
  "L85110KA1981PLC013115",
  "AAB-4321",
  "XYZ-0098",
  "U74140DL202PTC123456",          // wrong length
  "U74140XX2020PTC123456",         // bad state code
  "U74140TS2020PTC123456",         // legacy Telangana code: review
  "U74140DL2099PTC123456",         // impossible future year
  "AAB4321",                       // missing hyphen
  "U74140DL2020ZZZ123456",         // unknown company type
  " u74140dl2020ptc123456 ",       // mixed case + whitespace duplicate
  "",
  "   ",
  "U74140DL2020PTC123456"          // duplicate
].join("\n");

function statusLabel(r: ValidationRecord) {
  if (r.duplicateOf) return "Duplicate";
  return r.status === "valid" ? "Valid format" : r.status === "review" ? "Review" : "Invalid";
}

function HighlightedIdentifier({ record }: { record: ValidationRecord }) {
  if (!record.segments.length) return <code>{record.normalized || "—"}</code>;
  const chars = record.normalized.split("");
  const marks = new Map<number, "error" | "warning">();
  for (const s of record.segments) {
    if (s.status === "error" || s.status === "warning") {
      for (let i = s.start; i < Math.min(s.end, chars.length); i++) marks.set(i, s.status);
    }
  }
  // Character-level diagnostics take precedence for exact pinpoint highlights.
  for (const d of record.diagnostics) {
    if (d.start !== undefined && d.end !== undefined) {
      for (let i = d.start; i < Math.min(d.end, chars.length); i++) marks.set(i, d.severity === "warning" ? "warning" : "error");
    }
  }
  return <code className="identifier-code" aria-label={record.normalized}>
    {chars.map((char, i) => <span key={i} className={marks.has(i) ? `char-${marks.get(i)}` : ""}>{char}</span>)}
  </code>;
}

function App() {
  const [input, setInput] = useState("");
  const [records, setRecords] = useState<ValidationRecord[]>([]);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [showInput, setShowInput] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const worker = new Worker(new URL("./workers/validation.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<{ id: number; records: ValidationRecord[] }>) => {
      if (event.data.id !== requestId.current) return;
      setRecords(event.data.records);
      setBusy(false);
      setPage(1);
      setExpanded(null);
      setShowInput(false);
    };
    return () => worker.terminate();
  }, []);

  const lineCount = input.length ? input.split(/\r\n|\n|\r/).length : 0;
  const nonEmptyCount = input ? input.split(/\r\n|\n|\r/).filter(line => line.trim()).length : 0;

  const summary = useMemo(() => ({
    total: records.filter(r => !r.blank).length,
    valid: records.filter(r => !r.blank && r.status === "valid" && !r.duplicateOf).length,
    invalid: records.filter(r => !r.blank && r.status === "invalid").length,
    review: records.filter(r => !r.blank && r.status === "review").length,
    duplicates: records.filter(r => !r.blank && !!r.duplicateOf).length,
    cin: records.filter(r => !r.blank && r.type === "CIN").length,
    llpin: records.filter(r => !r.blank && r.type === "LLPIN").length
  }), [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter(r => {
      if (r.blank) return false;
      const matchesFilter =
        filter === "all" ||
        (filter === "valid" && r.status === "valid" && !r.duplicateOf) ||
        (filter === "invalid" && r.status === "invalid") ||
        (filter === "review" && r.status === "review") ||
        (filter === "duplicates" && !!r.duplicateOf) ||
        (filter === "cin" && r.type === "CIN") ||
        (filter === "llpin" && r.type === "LLPIN");
      const haystack = `${r.original} ${r.normalized} ${r.type} ${r.diagnostics.map(d => `${d.code} ${d.title} ${d.message}`).join(" ")}`.toLowerCase();
      return matchesFilter && (!q || haystack.includes(q));
    });
  }, [records, filter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  function runValidation() {
    if (!input.trim()) {
      setRecords([]);
      setNotice("Paste at least one CIN or LLPIN to validate.");
      textareaRef.current?.focus();
      return;
    }
    setNotice("");
    setBusy(true);
    setShowInput(true);
    const id = ++requestId.current;
    // Worker handles parsing and validation away from the main UI thread.
    workerRef.current?.postMessage({ id, text: input });
    if (!workerRef.current) {
      setRecords(validateBatch(input));
      setBusy(false);
    }
  }

  function loadSamples() {
    setInput(SAMPLE);
    setRecords([]);
    setFilter("all");
    setSearch("");
    setNotice("Sample data loaded. Select Validate to inspect the results.");
    setShowInput(true);
    textareaRef.current?.focus();
  }

  function clearAll() {
    setInput("");
    setRecords([]);
    setSearch("");
    setFilter("all");
    setNotice("");
    setExpanded(null);
    setShowInput(true);
    textareaRef.current?.focus();
  }

  async function onCopyValid() {
    try {
      const count = await copyValid(records);
      setNotice(count ? `Copied ${count} unique valid-format identifier(s).` : "No unique valid-format identifiers to copy.");
    } catch {
      setNotice("Clipboard access was blocked. Use HTTPS or localhost and check browser permissions.");
    }
  }

  function handleFile(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setInput(String(reader.result ?? ""));
      setNotice(`Loaded ${file.name}. Select Validate to process it.`);
      setShowInput(true);
    };
    reader.readAsText(file);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        runValidation();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => { setPage(1); }, [filter, search, pageSize]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark"><ShieldCheck size={22} /></div>
            <div><div className="brand-name">CIN / LLPIN Checker</div><div className="brand-sub">Bulk identifier validation</div></div>
          </div>
          <div className="header-actions">
            <span className="privacy"><LockKeyhole size={14} /> 100% local processing</span>
            <button className="btn btn-ghost btn-small" onClick={clearAll}><Trash2 size={15} /> Clear all</button>
          </div>
        </div>
      </header>

      <main className="main-content">
        <section className="intro">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> COMPLIANCE UTILITY</div>
            <h1>Validate company identifiers.<br /><span>Find issues instantly.</span></h1>
            <p>Check CINs and LLPINs in bulk, understand exact format errors, and export clean results.</p>
          </div>
          <div className="intro-note"><ShieldCheck size={19} /><span>Identifiers stay in your browser.<br /><b>No account. No upload.</b></span></div>
        </section>

        <section className={`input-panel panel ${!showInput && records.length ? "collapsed" : ""}`}>
          <div className="panel-heading">
            <div><h2>Paste identifiers</h2><p>One identifier per line. Mixed CIN and LLPIN input is supported.</p></div>
            {records.length > 0 && <button className="btn btn-ghost btn-small" onClick={() => setShowInput(v => !v)}>{showInput ? "Collapse input" : "Edit input"} <ChevronDown size={15} /></button>}
          </div>
          {showInput && <>
            <label className="sr-only" htmlFor="bulk-input">Paste CIN and LLPIN identifiers, one per line</label>
            <textarea
              id="bulk-input"
              ref={textareaRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={"Paste CIN or LLPIN here...\nU74140DL2020PTC123456\nAAB-4321"}
              spellCheck={false}
              autoCapitalize="characters"
            />
            <div className="input-meta">
              <span>{lineCount.toLocaleString()} lines <i>·</i> {nonEmptyCount.toLocaleString()} non-empty <i>·</i> {input.length.toLocaleString()} characters</span>
              <span className="shortcut"><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> to validate</span>
            </div>
            <div className="input-actions">
              <div className="left-actions">
                <button className="btn btn-secondary" onClick={loadSamples}><Sparkles size={16} /> Load samples</button>
                <label className="btn btn-secondary file-label"><UploadCloud size={16} /> Import .txt / .csv<input type="file" accept=".txt,.csv,text/plain,text/csv" onChange={e => handleFile(e.target.files?.[0])} /></label>
              </div>
              <button className="btn btn-primary" onClick={runValidation} disabled={busy || !input.trim()}>{busy ? <LoaderCircle className="spin" size={16} /> : <ShieldCheck size={16} />}{busy ? "Validating..." : "Validate identifiers"}</button>
            </div>
          </>}
        </section>

        {notice && <div className="notice" role="status"><Info size={16} /><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={15} /></button></div>}

        {records.length === 0 && !busy && (
          <section className="empty-grid">
            <div className="panel anatomy-panel">
              <div className="section-title"><div><h2>Know your identifier</h2><p>Visual format reference</p></div><span className="soft-tag">QUICK GUIDE</span></div>
              <div className="anatomy-block">
                <div className="anatomy-label"><b>CIN</b><span>21 characters</span></div>
                <div className="cin-anatomy">
                  <span className="seg seg-navy">U</span><span className="seg seg-blue">74140</span><span className="seg seg-teal">DL</span><span className="seg seg-purple">2020</span><span className="seg seg-orange">PTC</span><span className="seg seg-gray">123456</span>
                </div>
                <div className="anatomy-legend"><span>Listing</span><span>NIC</span><span>State</span><span>Year</span><span>Type</span><span>ROC no.</span></div>
              </div>
              <div className="anatomy-block">
                <div className="anatomy-label"><b>LLPIN</b><span>8 printed characters</span></div>
                <div className="llpin-anatomy"><span>AAB</span><i>-</i><span>4321</span></div>
                <div className="anatomy-legend llpin-legend"><span>3 letters</span><span>Separator</span><span>4 digits</span></div>
              </div>
            </div>
            <div className="panel how-panel">
              <div className="section-title"><div><h2>Simple by design</h2><p>Three steps, no setup required</p></div></div>
              <div className="how-step"><div className="step-icon"><Clipboard size={18} /></div><div><b>Paste your list</b><p>Copy identifiers from Excel, a document or a CSV file.</p></div></div>
              <div className="how-step"><div className="step-icon"><CheckCircle2 size={18} /></div><div><b>Review exact issues</b><p>See which segment failed and why, with clear diagnostics.</p></div></div>
              <div className="how-step"><div className="step-icon"><Download size={18} /></div><div><b>Copy or export</b><p>Take clean results back to your spreadsheet workflow.</p></div></div>
              <div className="privacy-callout"><LockKeyhole size={16} /><span>Your pasted identifiers are processed locally and are not sent to a server.</span></div>
            </div>
          </section>
        )}

        {busy && <div className="loading-panel panel"><LoaderCircle className="spin" size={24} /><b>Checking your identifiers…</b><span>Validation is running off the main UI thread.</span></div>}

        {records.length > 0 && !busy && (
          <section className="results-section">
            <div className="results-heading"><div><div className="eyebrow">BATCH REPORT</div><h2>Validation results</h2><p>{summary.total.toLocaleString()} non-empty records processed · {records.filter(r => r.blank).length} blank lines skipped</p></div><div className="export-actions"><button className="btn btn-secondary" onClick={onCopyValid}><Copy size={16} /> Copy valid</button><button className="btn btn-primary" onClick={() => exportCsv(records)}><FileSpreadsheet size={16} /> Export CSV</button></div></div>

            <div className="kpi-grid">
              <Kpi label="Total records" value={summary.total} icon={<Clipboard size={17} />} />
              <Kpi label="Valid format" value={summary.valid} icon={<CheckCircle2 size={17} />} tone="success" />
              <Kpi label="Invalid" value={summary.invalid} icon={<AlertCircle size={17} />} tone="danger" />
              <Kpi label="Needs review" value={summary.review} icon={<Info size={17} />} tone="warning" />
              <Kpi label="Duplicates" value={summary.duplicates} icon={<Copy size={17} />} />
            </div>

            <div className="results-toolbar">
              <div className="filter-pills" role="group" aria-label="Filter results">
                <FilterPill active={filter === "all"} onClick={() => setFilter("all")}>All {summary.total}</FilterPill>
                <FilterPill active={filter === "valid"} onClick={() => setFilter("valid")} tone="success">Valid {summary.valid}</FilterPill>
                <FilterPill active={filter === "invalid"} onClick={() => setFilter("invalid")} tone="danger">Invalid {summary.invalid}</FilterPill>
                <FilterPill active={filter === "review"} onClick={() => setFilter("review")} tone="warning">Review {summary.review}</FilterPill>
                <FilterPill active={filter === "duplicates"} onClick={() => setFilter("duplicates")}>Duplicates {summary.duplicates}</FilterPill>
                <FilterPill active={filter === "cin"} onClick={() => setFilter("cin")}>CIN {summary.cin}</FilterPill>
                <FilterPill active={filter === "llpin"} onClick={() => setFilter("llpin")}>LLPIN {summary.llpin}</FilterPill>
              </div>
              <div className="search-box"><Search size={16} /><input aria-label="Search validation results" placeholder="Search identifiers or errors…" value={search} onChange={e => setSearch(e.target.value)} /></div>
            </div>

            <div className="results-table-wrap panel">
              <div className="desktop-table">
                <table>
                  <thead><tr><th>LINE</th><th>IDENTIFIER</th><th>TYPE</th><th>STATUS</th><th>DIAGNOSTICS</th><th></th></tr></thead>
                  <tbody>
                    {visible.map(record => <ResultRow key={record.id} record={record} expanded={expanded === record.id} onToggle={() => setExpanded(expanded === record.id ? null : record.id)} />)}
                  </tbody>
                </table>
              </div>
              <div className="mobile-cards">
                {visible.map(record => <ResultCard key={record.id} record={record} expanded={expanded === record.id} onToggle={() => setExpanded(expanded === record.id ? null : record.id)} />)}
              </div>
              {visible.length === 0 && <div className="no-results"><Search size={22} /><b>No matching records</b><span>Try another search term or filter.</span></div>}
              <div className="pagination">
                <span>Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span>
                <div className="pagination-controls">
                  <label>Rows <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select></label>
                  <button className="icon-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>‹</button>
                  <span>Page {page} of {totalPages}</span>
                  <button className="icon-btn" aria-label="Next page" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>›</button>
                </div>
              </div>
            </div>
            <div className="disclaimer"><Info size={15} /><span><b>Format check only:</b> “Valid format” does not confirm MCA registration, existence, active status or legal authenticity. Historical codes and NIC membership may require official registry review.</span></div>
          </section>
        )}

        <footer><span>© {new Date().getFullYear()} CIN / LLPIN Checker</span><span>Client-side validation · No backend required</span></footer>
      </main>
    </div>
  );
}

function Kpi({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone?: string }) {
  return <div className={`kpi-card ${tone ?? ""}`}><div className="kpi-top"><span>{label}</span><span>{icon}</span></div><strong>{value.toLocaleString()}</strong></div>;
}
function FilterPill({ children, active, onClick, tone }: { children: React.ReactNode; active: boolean; onClick: () => void; tone?: string }) {
  return <button className={`filter-pill ${active ? "active" : ""} ${tone ?? ""}`} aria-pressed={active} onClick={onClick}>{children}</button>;
}
function StatusBadge({ record }: { record: ValidationRecord }) {
  const status = record.duplicateOf ? "duplicate" : record.status;
  const label = statusLabel(record);
  return <span className={`status-badge ${status}`}><span />{label}</span>;
}
function ResultRow({ record, expanded, onToggle }: { record: ValidationRecord; expanded: boolean; onToggle: () => void }) {
  return <>
    <tr className="result-row" onClick={onToggle} aria-expanded={expanded}>
      <td className="line-number">#{record.line}</td>
      <td><HighlightedIdentifier record={record} /></td>
      <td><span className="type-tag">{record.type}</span></td>
      <td><StatusBadge record={record} /></td>
      <td className="diagnostic-summary">{record.diagnostics.filter(d => d.severity !== "info").length || "—"} issue(s)</td>
      <td><button className="icon-btn" aria-label={`Expand line ${record.line}`} onClick={e => { e.stopPropagation(); onToggle(); }}>{expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button></td>
    </tr>
    {expanded && <tr><td colSpan={6}><Breakdown record={record} /></td></tr>}
  </>;
}
function ResultCard({ record, expanded, onToggle }: { record: ValidationRecord; expanded: boolean; onToggle: () => void }) {
  return <article className="result-card">
    <div className="result-card-top"><span className="line-number">LINE #{record.line}</span><StatusBadge record={record} /></div>
    <div className="result-card-id"><HighlightedIdentifier record={record} /></div>
    <div className="result-card-meta"><span className="type-tag">{record.type}</span><span>{record.diagnostics.filter(d => d.severity !== "info").length} issue(s)</span></div>
    <button className="expand-card" onClick={onToggle}>{expanded ? "Hide breakdown" : "View breakdown"} <ChevronDown size={15} /></button>
    {expanded && <Breakdown record={record} />}
  </article>;
}
function Breakdown({ record }: { record: ValidationRecord }) {
  return <div className="breakdown">
    <div className="breakdown-head"><div><b>Line {record.line} breakdown</b><span>Original: <code>{record.original || "blank"}</code></span></div>{record.duplicateOf && <span className="status-badge duplicate">Duplicate of line {record.duplicateOf}</span>}</div>
    {record.segments.length > 0 && <div className="segment-grid">
      {record.segments.map((s, i) => <div className={`segment-item ${s.status}`} key={i}><span>{s.name}</span><code>{s.value}</code><small>{s.message}</small></div>)}
    </div>}
    <div className="diagnostics-list">
      {record.diagnostics.length === 0 ? <div className="diagnostic good"><Check size={15} /><span>All configured structural checks passed.</span></div> :
        record.diagnostics.map((d, i) => <div className={`diagnostic ${d.severity}`} key={i}><span className="diagnostic-icon">{d.severity === "error" ? <AlertCircle size={15} /> : d.severity === "warning" ? <Info size={15} /> : <Check size={15} />}</span><div><b>{d.title}</b><p>{d.message}</p>{d.start !== undefined && <small>Normalized character positions: {d.start + 1}{d.end !== undefined && d.end > d.start ? `–${d.end}` : ""}</small>}</div></div>)}
    </div>
  </div>;
}

export default App;
