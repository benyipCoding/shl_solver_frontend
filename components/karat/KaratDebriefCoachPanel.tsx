"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import toast from "react-hot-toast";
import {
  Bot,
  Loader2,
  Send,
  Sparkles,
  User,
} from "lucide-react";

import { DebriefCoachMessage, KaratEvaluationReport } from "@/interfaces/karat";

interface KaratDebriefCoachPanelProps {
  report: KaratEvaluationReport;
  messages: DebriefCoachMessage[];
  onMessagesChange: (next: DebriefCoachMessage[]) => void;
  pendingPrompt?: { text: string; focusContext?: string; nonce: number } | null;
  onPendingPromptConsumed?: () => void;
}

export default function KaratDebriefCoachPanel({
  report,
  messages,
  onMessagesChange,
  pendingPrompt,
  onPendingPromptConsumed,
}: KaratDebriefCoachPanelProps) {
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamingReply, setStreamingReply] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const lastConsumedNonceRef = useRef<number>(0);

  const quickPrompts: { label: string; prompt: string; focus?: string }[] = [
    {
      label: "逐行对比我的 Part 1 代码与参考解",
      prompt:
        "请逐行对比我提交的 Part 1 代码和官方参考最优解：指出核心差距、隐藏用例失分原因（如有）以及怎么改写最清晰。",
      focus: "Coding Part 1",
    },
    {
      label: "给我技术问答 1 分钟英文满分口播稿",
      prompt:
        "针对本次面试的口语技术问答（Discussion），请指出我最关键的遗漏采分点，并给我一版 45-60 秒能在真实英文 Karat 脱口而出的高分回答模板（附中文逻辑拆解）。",
      focus: "Technical Discussion",
    },
    report.part_breakdown.length > 1
      ? {
          label: "帮我拆解没来得及做完的后续编程子问",
          prompt:
            "请用通俗易懂的步骤给我拆解这套题后续的编程子问：核心数据结构怎么选、关键边界坑点在哪，以及下次遇到同类递进题怎么快速切入？",
          focus: "Follow-up Coding Parts",
        }
      : {
          label: "帮我梳理这道代码题的边界坑点与重构技巧",
          prompt:
            "针对本场这道代码题，请帮我系统梳理最容易漏掉的边界条件、常见 Bug 以及如何把代码写得更清晰稳健。",
          focus: "Coding Part 1 Edge Cases",
        },
    {
      label: "按 Karat 评分规则，我下次最该改哪 3 件事？",
      prompt:
        "结合我这场的时间节奏、Hint 次数和五维得分，按真实 Karat 的 Fast Track / Invite 评分标准，告诉我下一场模拟考最该优先改正的 3 个具体动作。",
      focus: "Karat Strategy & Pacing",
    },
  ];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingReply]);

  const sendQuestion = useCallback(
    async (questionText: string, focusContext?: string) => {
      const trimmed = questionText.trim();
      if (!trimmed || streaming) return;

      setInput("");
      setStreaming(true);
      setStreamingReply("");

      const optimisticUserMsg: DebriefCoachMessage = {
        role: "user",
        content: trimmed,
        created_at: new Date().toISOString(),
      };
      const baseMessages = [...messages, optimisticUserMsg];
      onMessagesChange(baseMessages);

      try {
        const res = await fetch(
          `/api/karat/sessions/${encodeURIComponent(report.session_uid)}/debrief/chat`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              message: trimmed,
              focus_context: focusContext || undefined,
            }),
          }
        );

        if (!res.ok || !res.body) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "AI 复盘私教暂不可用");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let accumulated = "";
        let finalizedMessages: DebriefCoachMessage[] | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() || "";

          for (const block of blocks) {
            const lines = block.split("\n");
            let eventName = "message";
            const dataLines: string[] = [];
            for (const line of lines) {
              if (line.startsWith("event:")) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (!dataLines.length) continue;
            const rawData = dataLines.join("\n");
            let parsed: Record<string, unknown> = {};
            try {
              parsed = JSON.parse(rawData);
            } catch {
              continue;
            }

            if (eventName === "coach_delta" && typeof parsed.text === "string") {
              accumulated += parsed.text;
              setStreamingReply(accumulated);
            } else if (eventName === "coach_done") {
              if (Array.isArray(parsed.messages)) {
                finalizedMessages = parsed.messages as DebriefCoachMessage[];
              } else if (typeof parsed.reply === "string") {
                accumulated = parsed.reply;
              }
            } else if (eventName === "error") {
              throw new Error(
                typeof parsed.message === "string"
                  ? parsed.message
                  : "复盘私教回复异常"
              );
            }
          }
        }

        if (finalizedMessages) {
          onMessagesChange(finalizedMessages);
        } else if (accumulated.trim()) {
          onMessagesChange([
            ...baseMessages,
            {
              role: "assistant",
              content: accumulated.trim(),
              created_at: new Date().toISOString(),
            },
          ]);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "复盘追问失败，请重试";
        toast.error(msg);
        onMessagesChange(messages);
      } finally {
        setStreaming(false);
        setStreamingReply("");
      }
    },
    [messages, onMessagesChange, report.session_uid, streaming]
  );

  // Triggered when user clicks "向 AI 私教追问此题" from a Coding/Discussion card
  useEffect(() => {
    if (
      pendingPrompt &&
      pendingPrompt.nonce &&
      pendingPrompt.nonce !== lastConsumedNonceRef.current &&
      !streaming
    ) {
      lastConsumedNonceRef.current = pendingPrompt.nonce;
      onPendingPromptConsumed?.();
      sendQuestion(pendingPrompt.text, pendingPrompt.focusContext);
    }
  }, [pendingPrompt, onPendingPromptConsumed, sendQuestion, streaming]);

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-indigo-500/5 via-violet-500/5 to-transparent flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold">
              AI 1对1 考后复盘私教（Karat Debrief Coach）
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              已完整加载本场原题、参考解、你的代码、失败隐藏用例与全量逐字稿，对话自动云端保存
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-sm font-semibold">
          模型：{report.evaluator_model || "AI Coach"}
        </span>
      </div>

      {/* Quick Prompts */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40">
        <div className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2.5 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          一键高频复盘追问：
        </div>
        <div className="flex flex-wrap gap-2">
          {quickPrompts.map((qp) => (
            <button
              key={qp.label}
              disabled={streaming}
              onClick={() => sendQuestion(qp.prompt, qp.focus)}
              className="px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-sm font-medium text-indigo-700 dark:text-indigo-300 transition disabled:opacity-50 text-left"
            >
              {qp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Messages */}
      <div className="p-6 space-y-5 max-h-[560px] overflow-y-auto">
        {messages.length === 0 && !streamingReply ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center space-y-2">
            <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
              哪里没答好、哪道题没看懂，直接问我就行！
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
              你可以点击上方任一快捷按钮，或在下方自由提问（例如：「帮我把我写的 Part 1 改成 O(N)」「把第 2 个问答压成 3 句好背的英文模板」「我在哪个细节踩了 Karat 的扣分坑？」）。
            </p>
          </div>
        ) : (
          <>
            {messages.map((msg, idx) => (
              <div
                key={`${msg.role}-${idx}`}
                className={`flex gap-3 ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="w-8 h-8 rounded-lg bg-indigo-600/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div
                  className={`rounded-2xl px-4 py-3.5 text-sm leading-relaxed max-w-[88%] ${
                    msg.role === "user"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                  }`}
                >
                  {msg.role === "user" ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-2 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:text-sm prose-code:text-sm prose-li:my-1">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>
                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))}

            {streaming && (
              <div className="flex gap-3 justify-start">
                <div className="w-8 h-8 rounded-lg bg-indigo-600/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
                <div className="rounded-2xl px-4 py-3.5 text-sm leading-relaxed max-w-[88%] bg-slate-50 dark:bg-slate-950/70 border border-indigo-300/60 dark:border-indigo-500/40 text-slate-800 dark:text-slate-200">
                  {streamingReply ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-2 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:text-sm prose-code:text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {streamingReply}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <span className="text-slate-500">
                      正在结合你的代码与逐字稿思考复盘建议...
                    </span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-end gap-3"
      >
        <textarea
          rows={2}
          value={input}
          disabled={streaming}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendQuestion(input);
            }
          }}
          placeholder="针对本场面试任意追问（Enter 发送，Shift+Enter 换行）..."
          className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
        />
        <button
          type="submit"
          disabled={streaming || !input.trim()}
          className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition shrink-0"
        >
          {streaming ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          发送追问
        </button>
      </form>
    </div>
  );
}
