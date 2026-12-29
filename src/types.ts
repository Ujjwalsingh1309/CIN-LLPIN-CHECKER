export type IdentifierType = "CIN" | "LLPIN" | "UNKNOWN";
export type Status = "valid" | "invalid" | "review";
export type Segment = {
  name: string;
  value: string;
  start: number; // zero-based offset in normalized value
  end: number;   // exclusive
  status: "ok" | "error" | "warning";
  message?: string;
};
export type Diagnostic = {
  code: string;
  title: string;
  message: string;
  start?: number;
  end?: number;
  severity: "error" | "warning" | "info";
};
export type ValidationRecord = {
  id: number;
  line: number;
  original: string;
  normalized: string;
  type: IdentifierType;
  status: Status;
  diagnostics: Diagnostic[];
  segments: Segment[];
  duplicateOf?: number;
  blank?: boolean;
};
