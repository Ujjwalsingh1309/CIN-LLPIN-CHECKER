export type NormalizedInput = {
  value: string;
  notes: string[];
};

export function normalizeIdentifier(input: string): NormalizedInput {
  let value = input.trim();
  const notes: string[] = [];

  if (value !== input) notes.push("Trimmed surrounding whitespace.");

  const quotePairs: Array<[string, string]> = [
    ['"', '"'], ["'", "'"], ["“", "”"], ["‘", "’"]
  ];
  for (const [open, close] of quotePairs) {
    if (value.startsWith(open) && value.endsWith(close) && value.length >= 2) {
      value = value.slice(open.length, -close.length).trim();
      notes.push("Removed matching surrounding quotes.");
      break;
    }
  }

  if (/[;,]$/.test(value)) {
    value = value.slice(0, -1).trimEnd();
    notes.push("Removed one trailing comma/semicolon.");
  }

  const upper = value.toUpperCase();
  if (upper !== value) {
    value = upper;
    notes.push("Converted letters to uppercase.");
  }

  // Normalize common pasted Unicode dash variants only when they are the LLPIN separator.
  if (/^[A-Z]{3}[‐‑‒–—−][0-9]{4}$/.test(value)) {
    value = value.replace(/[‐‑‒–—−]/, "-");
    notes.push("Normalized Unicode hyphen to ASCII hyphen.");
  }

  return { value, notes };
}

export function detectIdentifier(value: string): "CIN" | "LLPIN" | "UNKNOWN" {
  if (/^[LU][A-Z0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/.test(value)) return "CIN";
  if (/^[A-Z]{3}-?[0-9]{4}$/.test(value)) return "LLPIN";
  // Recognize likely CIN inputs with wrong segment values/length for useful diagnostics.
  if (/^[LU]/.test(value) && value.length >= 12) return "CIN";
  if (/^[A-Z]{2,4}-?[0-9]{3,5}$/.test(value)) return "LLPIN";
  return "UNKNOWN";
}
