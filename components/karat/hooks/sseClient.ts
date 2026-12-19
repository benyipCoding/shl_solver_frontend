/**
 * Incremental Server-Sent Events (SSE) parser over Fetch ReadableStream.
 * Supports POST multipart/JSON requests and AbortSignal barge-in cancellation.
 */

export interface SseMessage {
  event: string;
  data: Record<string, unknown>;
}

export async function consumeSseStream(
  response: Response,
  onEvent: (msg: SseMessage) => void
): Promise<void> {
  if (!response.ok) {
    let errMessage = `HTTP ${response.status}`;
    try {
      const json = await response.json();
      errMessage = json.error || json.message || errMessage;
    } catch {
      const txt = await response.text().catch(() => "");
      if (txt) errMessage = txt;
    }
    throw new Error(errMessage);
  }

  const body = response.body;
  if (!body) throw new Error("Empty SSE stream");

  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const flushBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    try {
      const parsed = JSON.parse(rawData);
      onEvent({ event: eventName, data: parsed });
    } catch {
      onEvent({ event: eventName, data: { raw: rawData } });
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let splitIdx = buffer.indexOf("\n\n");
      while (splitIdx !== -1) {
        const block = buffer.slice(0, splitIdx).trim();
        buffer = buffer.slice(splitIdx + 2);
        if (block) flushBlock(block);
        splitIdx = buffer.indexOf("\n\n");
      }
    }
    if (buffer.trim()) {
      flushBlock(buffer.trim());
    }
  } finally {
    reader.releaseLock();
  }
}
