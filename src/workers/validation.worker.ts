/// <reference lib="webworker" />
import { validateBatch } from "../validation/validate";

self.onmessage = (event: MessageEvent<{ id: number; text: string }>) => {
  const { id, text } = event.data;
  const records = validateBatch(text);
  self.postMessage({ id, records });
};
export {};
