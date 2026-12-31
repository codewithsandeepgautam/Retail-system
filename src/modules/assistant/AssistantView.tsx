"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useRef, useState } from "react";
import { FiSend, FiSquare } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/http-client";
import { canViewFinancials, hasPermission } from "@/lib/permissions";
import type { Role } from "@/types/domain";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
  error?: string;
}

interface UsageLogItem {
  id: string;
  requestId: string;
  model: string;
  totalTokens: number | null;
  toolCallsCount: number;
  durationMs: number;
  status: string;
  errorCode: string | null;
  createdAt: string;
}

export function AssistantView() {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "WAREHOUSE") as Role;
  const showFinancials = canViewFinancials(role);
  const canViewUsage = hasPermission(role, "assistant:usage_read");

  const [tab, setTab] = useState<"chat" | "usage">("chat");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const messageSeqRef = useRef(0);

  const suggestions = showFinancials
    ? [
        "Which products are currently low on stock?",
        "Show pending orders above INR 50,000.",
        "What are our top selling products over the last 30 days?",
        "Give me a 30-day order summary for our company.",
      ]
    : [
        "Which products are currently low on stock?",
        "List pending orders waiting for packing or dispatch.",
        "What are our top moving products by units in the last 30 days?",
        "Show a 30-day stock and fulfillment summary.",
      ];

  const usageQuery = useQuery({
    queryKey: ["assistant", "usage"],
    enabled: canViewUsage && tab === "usage",
    queryFn: () => apiRequest<UsageLogItem[]>("/api/v1/assistant/usage?limit=30"),
  });

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    messageSeqRef.current += 1;
    const seq = messageSeqRef.current;
    const userMsg: ChatMessage = {
      id: `u-${seq}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `a-${seq}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      toolsUsed: [],
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantPlaceholder]);
    setInput("");
    setStreaming(true);
    setActiveTool(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/v1/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          errPayload?.error?.message ?? `Assistant returned HTTP ${response.status}`,
        );
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("Empty response stream");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const lines = frame.split("\n");
          const eventLine = lines.find((l) => l.startsWith("event:"));
          const dataLine = lines.find((l) => l.startsWith("data:"));
          if (!eventLine || !dataLine) continue;

          const eventName = eventLine.slice(6).trim();
          const data = JSON.parse(dataLine.slice(5).trim()) as {
            text?: string;
            name?: string;
            status?: string;
            message?: string;
          };

          if (eventName === "tool" && data.name) {
            if (data.status === "running") {
              setActiveTool(data.name);
            } else {
              setActiveTool(null);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        toolsUsed: Array.from(new Set([...(m.toolsUsed ?? []), data.name!])),
                      }
                    : m,
                ),
              );
            }
          } else if (eventName === "delta" && data.text) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + data.text } : m,
              ),
            );
          } else if (eventName === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, error: data.message ?? "Assistant error occurred." }
                  : m,
              ),
            );
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: m.content || "Generation stopped." }
              : m,
          ),
        );
      } else {
        const message =
          err instanceof Error ? err.message : "Failed to reach assistant service.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, error: message } : m,
          ),
        );
      }
    } finally {
      setStreaming(false);
      setActiveTool(null);
      abortRef.current = null;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#182233]">
            Assistant
          </h1>
          <p className="text-xs text-[#64748b]">
            Read-only operations assistant scoped strictly to {session?.user?.tenantName} and{" "}
            {role.toLowerCase()} permissions
          </p>
        </div>

        {canViewUsage ? (
          <div className="inline-flex rounded-[6px] border border-[#e3e7ee] bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`rounded-[5px] px-3 py-1.5 font-medium cursor-pointer ${
                tab === "chat" ? "bg-[#eef2fc] text-[#2c4396]" : "text-[#64748b]"
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("usage")}
              className={`rounded-[5px] px-3 py-1.5 font-medium cursor-pointer ${
                tab === "usage" ? "bg-[#eef2fc] text-[#2c4396]" : "text-[#64748b]"
              }`}
            >
              Usage logs
            </button>
          </div>
        ) : null}
      </div>

      {tab === "usage" && canViewUsage ? (
        <div className="stockora-card overflow-hidden">
          <div className="stockora-table-wrap">
            <table className="stockora-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Model</th>
                  <th>Status</th>
                  <th className="text-right">Tools</th>
                  <th className="text-right">Tokens</th>
                  <th className="text-right">Duration</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {(usageQuery.data?.data ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-[#64748b]">
                      No AI assistant requests recorded yet.
                    </td>
                  </tr>
                ) : (
                  (usageQuery.data?.data ?? []).map((log) => (
                    <tr key={log.id}>
                      <td className="text-xs tabular-nums text-[#64748b] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </td>
                      <td className="font-mono text-[11px]">{log.model}</td>
                      <td className="text-xs font-medium">{log.status}</td>
                      <td className="text-right tabular-nums text-xs">{log.toolCallsCount}</td>
                      <td className="text-right tabular-nums text-xs">
                        {log.totalTokens ?? "N/A"}
                      </td>
                      <td className="text-right tabular-nums text-xs">{log.durationMs} ms</td>
                      <td className="text-xs text-[#991b1b]">{log.errorCode ?? "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="stockora-card flex min-h-[540px] flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="space-y-4 py-8">
                <p className="text-sm text-[#3f4d63]">
                  Ask a question about live stock levels, pending orders, top products, or
                  estimated runout days. All queries use strict read-only tools.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {suggestions.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="rounded-[6px] border border-[#e3e7ee] bg-[#fafbfc] p-3 text-left text-xs font-medium text-[#182233] hover:border-[#cfd6e2] hover:bg-[#f1f3f7] cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-[8px] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-[#182233] text-white"
                        : "border border-[#e3e7ee] bg-[#fafbfc] text-[#182233]"
                    }`}
                  >
                    {msg.toolsUsed && msg.toolsUsed.length > 0 ? (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {msg.toolsUsed.map((t) => (
                          <span
                            key={t}
                            className="rounded bg-[#eef2fc] px-1.5 py-0.5 font-mono text-[10px] text-[#2c4396]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {msg.content || (streaming && msg.role === "assistant" && !msg.error ? "Thinking..." : "")}

                    {msg.error ? (
                      <p className="mt-2 rounded bg-[#fef2f2] px-2.5 py-1.5 text-xs text-[#991b1b]">
                        {msg.error}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))
            )}

            {activeTool ? (
              <p className="text-xs text-[#64748b]">
                Querying <code className="font-mono text-[#3652b3]">{activeTool}</code>...
              </p>
            ) : null}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="border-t border-[#e3e7ee] p-3.5 flex items-end gap-2.5"
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder="Ask about low stock, pending orders, top products, or runout estimates..."
              className="min-h-[44px] max-h-[120px] resize-none text-sm"
            />
            {streaming ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop generation"
              >
                <FiSquare className="h-3.5 w-3.5" /> Stop
              </Button>
            ) : (
              <Button type="submit" disabled={!input.trim()}>
                <FiSend className="h-3.5 w-3.5" /> Send
              </Button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
