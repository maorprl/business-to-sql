import type { WorkflowEvent } from "./contracts";

export async function readEvents(response: Response, onEvent: (event: WorkflowEvent) => void) {
  if (!response.ok || !response.body) {
    const failure = await response.json().catch(() => undefined);
    throw new Error(typeof failure?.error === "string" ? failure.error : "לא התקבלה תשובה מהשרת.");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let terminal = false;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += chunk.value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line) as WorkflowEvent;
        onEvent(event);
        if (event.type === "result" || event.type === "error") terminal = true;
      }
    }
    if (!terminal || buffer.trim()) throw new Error("החיבור נסגר לפני סיום התהליך.");
  } finally {
    reader.releaseLock();
  }
}
