import { describe, expect, it } from "vitest";
import { validateBatch } from "../validation/validate";

describe("bulk validation", () => {
  it("accepts a structurally valid CIN", () => {
    const [record] = validateBatch("U74140DL2020PTC123456");
    expect(record.type).toBe("CIN");
    expect(record.status).toBe("valid");
  });
  it("flags a bad state segment precisely", () => {
    const [record] = validateBatch("U74140XX2020PTC123456");
    expect(record.diagnostics.some(d => d.code === "CIN_STATE_UNKNOWN" && d.start === 6 && d.end === 8)).toBe(true);
  });
  it("flags TS for review, not as a silent substitution", () => {
    const [record] = validateBatch("U74140TS2020PTC123456");
    expect(record.diagnostics.some(d => d.code === "CIN_LEGACY_TS_REVIEW")).toBe(true);
    expect(record.status).toBe("review");
  });
  it("accepts LLPIN with hyphen and warns when it is missing", () => {
    expect(validateBatch("AAB-4321")[0].status).toBe("valid");
    expect(validateBatch("AAB4321")[0].diagnostics.some(d => d.code === "LLPIN_MISSING_HYPHEN")).toBe(true);
  });
  it("keeps blank lines and identifies duplicates", () => {
    const records = validateBatch("AAB-4321\n\nAAB-4321");
    expect(records[1].blank).toBe(true);
    expect(records[2].duplicateOf).toBe(1);
  });
});

describe("edge-case regression coverage", () => {
  it("accepts lowercase L/U listing flags after case normalization", () => {
    expect(validateBatch("l74140dl2020ptc123456")[0].status).toBe("valid");
    expect(validateBatch("u74140dl2020ptc123456")[0].status).toBe("valid");
  });
  it("reports both short and long CIN lengths", () => {
    expect(validateBatch("U74140DL202PTC123456")[0].diagnostics.some(d => d.code === "CIN_LENGTH")).toBe(true);
    expect(validateBatch("U74140DL2020PTC1234567")[0].diagnostics.some(d => d.code === "CIN_LENGTH")).toBe(true);
  });
  it("rejects future and implausibly early years", () => {
    expect(validateBatch("U74140DL2099PTC123456")[0].diagnostics.some(d => d.code === "CIN_YEAR_IMPLAUSIBLE")).toBe(true);
    expect(validateBatch("U74140DL1800PTC123456")[0].diagnostics.some(d => d.code === "CIN_YEAR_IMPLAUSIBLE")).toBe(true);
  });
  it("keeps all-zero registration number as review, not a false valid", () => {
    const record = validateBatch("U74140DL2020PTC000000")[0];
    expect(record.status).toBe("review");
    expect(record.diagnostics.some(d => d.code === "CIN_REG_NUMBER_ZERO")).toBe(true);
  });
  it("recognizes missing-hyphen LLPIN and rejects a five-digit suffix", () => {
    expect(validateBatch("AAA1234")[0].diagnostics.some(d => d.code === "LLPIN_MISSING_HYPHEN")).toBe(true);
    const bad = validateBatch("AAA-12345")[0];
    expect(bad.status).toBe("invalid");
    expect(bad.diagnostics.some(d => d.code === "LLPIN_SUFFIX")).toBe(true);
  });
  it("splits Excel tab/comma-separated cells into separate records", () => {
    const records = validateBatch("AAB-4321\tXYZ-0098, U74140DL2020PTC123456");
    expect(records).toHaveLength(3);
    expect(records.map(r => r.type)).toEqual(["LLPIN", "LLPIN", "CIN"]);
  });
});
