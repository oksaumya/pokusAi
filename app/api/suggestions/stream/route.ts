import { NextRequest } from "next/server";
import { getAllActiveSuggestions } from "@/lib/db/queries/suggestions";
import { registerClient } from "@/lib/triggers/suggestionQueue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      // Send initial batch of active suggestions
      try {
        const active = getAllActiveSuggestions();
        for (const s of active) {
          const payload = JSON.parse(s.payload);
          const event = {
            type: s.type,
            action: "new",
            suggestion: { ...s, payload },
          };
          controller.enqueue(
            encoder.encode(`event: suggestion\ndata: ${JSON.stringify(event)}\n\n`)
          );
        }

        // Send keepalive comment
        controller.enqueue(encoder.encode(`: connected\n\n`));
      } catch {
        // DB might not be ready
      }

      // Register for future broadcasts
      const unregister = registerClient(controller);

      // Keepalive every 15 seconds
      const keepalive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: keepalive\n\n`));
        } catch {
          clearInterval(keepalive);
        }
      }, 15_000);

      // Cleanup on disconnect
      request.signal.addEventListener("abort", () => {
        clearInterval(keepalive);
        unregister();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
