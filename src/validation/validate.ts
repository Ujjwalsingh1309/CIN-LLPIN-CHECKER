import type { Diagnostic, Segment, ValidationRecord } from "../types";
import { CIN_COMPANY_TYPES, CIN_STATE_CODES } from "./referenceData";
import { detectIdentifier, normalizeIdentifier } from "./normalize";

function diag(
  code: string, title: string, message: string,
  start?: number, end?: number, severity: Diagnostic["severity"] = "error"
): Diagnostic {
  return { code, title, message, start, end, severity };
}

function validateCin(value: string): { diagnostics: Diagnostic[]; segments: Segment[] } {
  const diagnostics: Diagnostic[] = [];
  const segments: Segment[] = [];
  const expected = [
    { name: "Listing flag", start: 0, end: 1 },
    { name: "NIC code", start: 1, end: 6 },
    { name: "State / UT code", start: 6, end: 8 },
    { name: "Incorporation year", start: 8, end: 12 },
    { name: "Company type", start: 12, end: 15 },
    { name: "Registration number", start: 15, end: 21 }
  ];

  if (value.length !== 21) {
    diagnostics.push(diag(
      "CIN_LENGTH", "Incorrect CIN length",
      `Expected 21 characters; received ${value.length}. ${value.length > 21 ? "Unexpected extra character(s) begin at position 22; later segment alignment may be affected." : `Missing ${21 - value.length} character(s); the exact deletion position cannot be inferred, so later segment checks may be shifted.`}`,
      Math.min(value.length, 21), Math.max(value.length, 21)
    ));
  }

  for (const field of expected) {
    const part = value.slice(field.start, field.end);
    const exists = part.length === field.end - field.start;
    let status: Segment["status"] = "ok";
    let message = "";

    if (!exists) {
      status = "error";
      message = `Expected ${field.end - field.start} characters at positions ${field.start + 1}–${field.end}; received ${part.length}.`;
    }

    if (field.name === "Listing flag" && exists && !/^[LU]$/.test(part)) {
      status = "error";
      message = "Expected L (listed) or U (unlisted).";
      diagnostics.push(diag("CIN_LISTING_FLAG", "Invalid listing flag", message, field.start, field.end));
    } else if (field.name === "NIC code" && exists && !/^[0-9]{5}$/.test(part)) {
      status = "error";
      message = "NIC segment must contain exactly five digits (positions 2–6).";
      diagnostics.push(diag("CIN_NIC_FORMAT", "Invalid NIC segment", message, field.start, field.end));
    } else if (field.name === "NIC code" && exists && /^[0-9]{5}$/.test(part)) {
      status = "ok";
      message = "Five-digit shape accepted. NIC membership is not verified because an authoritative, versioned NIC list is not bundled.";
      diagnostics.push(diag("NIC_MEMBERSHIP_UNVERIFIED", "NIC membership not verified", message, field.start, field.end, "info"));
    } else if (field.name === "State / UT code" && exists && !/^[A-Z]{2}$/.test(part)) {
      status = "error";
      message = "State/UT segment must contain two uppercase letters.";
      diagnostics.push(diag("CIN_STATE_FORMAT", "Invalid state-code format", message, field.start, field.end));
    } else if (field.name === "State / UT code" && exists && /^[A-Z]{2}$/.test(part)) {
      if (part === "TS") {
        status = "warning";
        message = "TS is not included in this CIN allow-list. Telangana is represented as TG in the configured reference set; verify this record against MCA before rejecting it.";
        diagnostics.push(diag("CIN_LEGACY_TS_REVIEW", "Legacy Telangana code needs review", message, field.start, field.end, "warning"));
      } else if (!CIN_STATE_CODES.has(part)) {
        status = "error";
        message = `State/UT code "${part}" is not in the configured CIN reference list.`;
        diagnostics.push(diag("CIN_STATE_UNKNOWN", "Unknown state/UT code", message, field.start, field.end));
      }
    } else if (field.name === "Incorporation year" && exists && !/^[0-9]{4}$/.test(part)) {
      status = "error";
      message = "Year segment must contain four digits.";
      diagnostics.push(diag("CIN_YEAR_FORMAT", "Invalid incorporation-year format", message, field.start, field.end));
    } else if (field.name === "Incorporation year" && exists && /^[0-9]{4}$/.test(part)) {
      const year = Number(part);
      const currentYear = new Date().getFullYear();
      if (year < 1850 || year > currentYear) {
        status = "error";
        message = `Year ${part} is outside the plausibility range 1850–${currentYear}. This is a plausibility check, not an MCA allocation rule.`;
        diagnostics.push(diag("CIN_YEAR_IMPLAUSIBLE", "Implausible incorporation year", message, field.start, field.end));
      }
    } else if (field.name === "Company type" && exists && !/^[A-Z]{3}$/.test(part)) {
      status = "error";
      message = "Company type must contain three uppercase letters.";
      diagnostics.push(diag("CIN_TYPE_FORMAT", "Invalid company-type format", message, field.start, field.end));
    } else if (field.name === "Company type" && exists && /^[A-Z]{3}$/.test(part) && !CIN_COMPANY_TYPES.has(part)) {
      status = "error";
      message = `Company type "${part}" is not in the configured common-code list. Historical or less-common codes may require MCA review.`;
      diagnostics.push(diag("CIN_TYPE_UNKNOWN", "Unknown company type", message, field.start, field.end));
    } else if (field.name === "Registration number" && exists && !/^[0-9]{6}$/.test(part)) {
      status = "error";
      message = "Registration number must contain exactly six digits; leading zeros are significant.";
      diagnostics.push(diag("CIN_REG_NUMBER_FORMAT", "Invalid registration number", message, field.start, field.end));
    } else if (field.name === "Registration number" && exists && part === "000000") {
      status = "warning";
      message = "All-zero registration number is a placeholder-like value. Confirm the exact CIN against MCA; it is not rejected by shape alone.";
      diagnostics.push(diag("CIN_REG_NUMBER_ZERO", "Suspicious registration number", message, field.start, field.end, "warning"));
    }

    if (exists && !message) message = "Segment shape accepted.";
    segments.push({ name: field.name, value: part || "—", start: field.start, end: field.end, status, message });
  }

  return { diagnostics, segments };
}

function validateLlpin(value: string): { diagnostics: Diagnostic[]; segments: Segment[] } {
  const diagnostics: Diagnostic[] = [];
  const segments: Segment[] = [];
  const missingHyphen = /^[A-Z]{3}[0-9]{4}$/.test(value);
  if (missingHyphen) {
    diagnostics.push(diag(
      "LLPIN_MISSING_HYPHEN", "Missing LLPIN hyphen",
      "The 3-letter and 4-digit groups need a hyphen. A safe normalized suggestion is shown below.",
      3, 3, "warning"
    ));
  }

  if (!/^[A-Z]{3}-?[0-9]{4}$/.test(value)) {
    if (value.length !== 8 && value.length !== 7) {
      diagnostics.push(diag("LLPIN_LENGTH", "Incorrect LLPIN length", `Expected 8 printed characters with a hyphen (or 7 characters when the hyphen is omitted); received ${value.length}.`, Math.min(value.length, 8), Math.max(value.length, 8)));
    }
    if (!/^[A-Z]{3}/.test(value)) {
      diagnostics.push(diag("LLPIN_PREFIX", "Invalid LLPIN prefix", "Positions 1–3 must be three letters A–Z.", 0, Math.min(3, value.length)));
    }
    if (value.includes("-") && !/^[A-Z]{3}-/.test(value)) {
      diagnostics.push(diag("LLPIN_HYPHEN_POSITION", "Incorrect hyphen position", "The hyphen must appear after the third letter.", value.indexOf("-"), value.indexOf("-") + 1));
    }
    const digitStart = value.includes("-") ? value.indexOf("-") + 1 : 3;
    if (!/^[0-9]{4}$/.test(value.slice(digitStart))) {
      diagnostics.push(diag("LLPIN_SUFFIX", "Invalid LLPIN numeric suffix", "The final group must contain exactly four digits.", Math.min(digitStart, value.length), value.length));
    }
  }

  const display = missingHyphen ? `${value.slice(0, 3)}-${value.slice(3)}` : value;
  segments.push(
    { name: "Alphabetic prefix", value: display.slice(0, 3) || "—", start: 0, end: 3, status: /^[A-Z]{3}/.test(value) ? "ok" : "error", message: "Three letters A–Z." },
    { name: "Separator", value: display[3] || "—", start: 3, end: 4, status: display[3] === "-" ? "ok" : "warning", message: "Hyphen separator." },
    { name: "Numeric suffix", value: display.slice(4) || "—", start: 4, end: 8, status: /^[A-Z]{3}-?[0-9]{4}$/.test(value) ? "ok" : "error", message: "Four digits." }
  );
  return { diagnostics, segments };
}

export function validateBatch(rawText: string): ValidationRecord[] {
  const lines = rawText.split(/\r\n|\n|\r/);
  const records: ValidationRecord[] = [];
  const firstSeen = new Map<string, number>();

  lines.forEach((lineText, index) => {
    // Excel commonly pastes multiple cells on one visual line, separated by tabs
    // or commas. Treat each cell as its own candidate instead of rejecting the row.
    const cells = /[\t,]/.test(lineText)
      ? lineText.split(/[\t,]+/).map(cell => cell.trim()).filter(Boolean)
      : [lineText];
    const candidates = cells.length ? cells : [lineText];

    candidates.forEach((original) => {
    const normalizedResult = normalizeIdentifier(original);
    const normalized = normalizedResult.value;
    if (!normalized) {
      records.push({
        id: records.length, line: index + 1, original, normalized: "", type: "UNKNOWN",
        status: "review", diagnostics: [diag("BLANK_LINE", "Blank line", "This line contains no identifier.", undefined, undefined, "info")],
        segments: [], blank: true
      });
      return;
    }

    const type = detectIdentifier(normalized);
    let diagnostics: Diagnostic[] = normalizedResult.notes.map(note =>
      diag("NORMALIZED", "Input normalized", note, undefined, undefined, "info")
    );
    let segments: Segment[] = [];

    if (type === "CIN") {
      const result = validateCin(normalized);
      diagnostics = diagnostics.concat(result.diagnostics);
      segments = result.segments;
    } else if (type === "LLPIN") {
      const result = validateLlpin(normalized);
      diagnostics = diagnostics.concat(result.diagnostics);
      segments = result.segments;
    } else {
      diagnostics.push(diag(
        "UNKNOWN_IDENTIFIER", "Identifier not recognized",
        "Input does not match a recognizable CIN or domestic LLPIN shape. Check the value and remove internal spaces or unrelated text."
      ));
    }

    let status: ValidationRecord["status"] = "valid";
    if (diagnostics.some(d => d.severity === "error")) status = "invalid";
    else if (diagnostics.some(d => d.severity === "warning") || type === "UNKNOWN") status = "review";

    const record: ValidationRecord = {
      id: records.length, line: index + 1, original, normalized, type, status, diagnostics, segments
    };
    const duplicateKey = `${type}:${normalized}`;
    if (type !== "UNKNOWN" && firstSeen.has(duplicateKey)) {
      record.duplicateOf = firstSeen.get(duplicateKey)! + 1;
      record.diagnostics.push(diag("DUPLICATE", "Duplicate identifier", `Same normalized identifier first appeared on line ${record.duplicateOf}.`, undefined, undefined, "info"));
    } else if (type !== "UNKNOWN") {
      firstSeen.set(duplicateKey, index);
    }
    records.push(record);
    });
  });

  return records;
}
