import { z } from "zod";
import {
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import { createAssistantStream } from "@/modules/assistant/service";

export const runtime = "nodejs";
export const maxDuration = 60;

const chatBodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      }),
    )
    .min(1)
    .max(20),
});

export const POST = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("assistant:chat");
  const body = await parseJsonBody<unknown>(request);
  const parsed = chatBodySchema.parse(body);

  const stream = await createAssistantStream({
    ctx,
    messages: parsed.messages,
    signal: request.signal,
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
