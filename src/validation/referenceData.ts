/**
 * CIN reference data is deliberately versioned and conservative.
 * State codes are commonly documented CIN jurisdiction codes, not ISO codes.
 * Historical/edge values should be checked against the relevant MCA record.
 */
export const CIN_STATE_CODES = new Set([
  "AN", "AP", "AR", "AS", "BR", "CH", "CG", "DD", "DL", "DN", "GA",
  "GJ", "HP", "HR", "JH", "JK", "KA", "KL", "LD", "MH", "ML", "MN",
  "MP", "MZ", "NL", "OR", "PB", "PY", "RJ", "SK", "TN", "TG", "TR",
  "UP", "UT", "WB"
]);

/**
 * Commonly encountered CIN company-type codes.
 * This is not asserted to be an exhaustive historical MCA allocation list.
 */
export const CIN_COMPANY_TYPES = new Set([
  "PTC", "PLC", "OPC", "GOI", "SGC", "FLC", "FTC",
  "GAP", "GAT", "NPL", "ULL", "ULT"
]);

/**
 * Five-digit NIC 2008 values are not exhaustively embedded here.
 * Format is checked locally; semantic NIC membership is intentionally "review"
 * until a verified, versioned official dataset is supplied.
 */
export const REFERENCE_VERSION = "starter-2026-12";
