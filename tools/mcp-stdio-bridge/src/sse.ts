/**
 * Incrementally decodes a Server-Sent Events byte stream and invokes [onData] once per non-empty
 * event frame (joining multi-line `data:` fields with `\n`, skipping `:` comments, flushing any
 * trailing frame on EOF, and always releasing the reader lock).
 */
export async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  onData: (payload: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let dataLines: string[] = [];

  const flush = (): void => {
    if (dataLines.length === 0) {
      return;
    }
    const payload = dataLines.join("\n").trim();
    dataLines = [];
    if (payload.length > 0) {
      onData(payload);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        if (buffer.length > 0) {
          processSseLine(buffer, dataLines, flush);
        }
        flush();
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        processSseLine(line, dataLines, flush);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function processSseLine(line: string, dataLines: string[], flush: () => void): void {
  if (line === "") {
    flush();
    return;
  }
  if (line.startsWith(":")) {
    return;
  }
  if (line.startsWith("data:")) {
    const raw = line.slice(5);
    dataLines.push(raw.startsWith(" ") ? raw.slice(1) : raw);
  }
}
