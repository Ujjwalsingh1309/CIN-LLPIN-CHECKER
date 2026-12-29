import type { ValidationRecord } from "../types";

function csvCell(value: string): string {
  // Prefix formula-like content so opening the CSV in spreadsheet software cannot execute it.
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportCsv(records: ValidationRecord[]) {
  const headers = ["Line", "Original input", "Normalized", "Type", "Status", "Duplicate of", "Error codes", "Diagnostics"];
  const rows = records.map(r => [
    String(r.line), r.original, r.normalized, r.type, r.status,
    r.duplicateOf ? String(r.duplicateOf) : "",
    r.diagnostics.map(d => d.code).join("|"),
    r.diagnostics.map(d => d.message).join(" | ")
  ]);
  const csv = [headers, ...rows].map(row => row.map(v => csvCell(String(v))).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cin-llpin-validation-results.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export async function copyValid(records: ValidationRecord[]) {
  const values = records
    .filter(r => !r.blank && r.status === "valid" && !r.duplicateOf)
    .map(r => r.normalized);
  await navigator.clipboard.writeText(values.join("\n"));
  return values.length;
}
