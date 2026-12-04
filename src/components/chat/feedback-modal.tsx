"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, MessageSquarePlus, X } from "lucide-react";
import { openFeedback } from "@/lib/chat-bus";
import { cn } from "@/lib/utils";
import { site } from "@/lib/content";

// Keep email drafts concise. Feedback has no server-side storage.
const MAX_WORDS = 100;

const wordCount = (text: string) => {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
};

// Reusable trigger (chat panel footer and page footer). It only signals via the
// bus; the modal itself is lifted to the root so its backdrop covers the
// viewport (the sliding chat panel uses a CSS transform, which would otherwise
// trap a fixed-position child inside it).
export function FeedbackTrigger({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => openFeedback()}
      className={cn(
        "flex items-center gap-1.5 font-meta text-[11px] text-tertiary transition-colors hover:text-secondary",
        className
      )}
    >
      <MessageSquarePlus className="h-3.5 w-3.5" />
      Share feedback
    </button>
  );
}

/*
  Feedback opens a draft in the visitor email app. Only the visitor sends it.
  No database, server-side delivery, or success claim is involved.
  Rendered at the root so it overlays the whole viewport.
*/
export function FeedbackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [message, setMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setMessage("");
      const timer = setTimeout(() => textareaRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const words = wordCount(message);
  const overLimit = words > MAX_WORDS;

  const canCompose = Boolean(message.trim()) && !overLimit;
  const mailto = `mailto:${site.email}?subject=${encodeURIComponent("Portfolio feedback")}&body=${encodeURIComponent(message.trim())}`;

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share feedback"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close feedback"
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
      />
      <div className="relative w-full max-w-[400px] rounded-xl border bg-panel p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[13px] font-medium text-primary">Share feedback</p>
            <p className="mt-0.5 font-meta text-[10px] text-tertiary">
              Your email app opens with this note. Review and send it there.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback"
            className="text-secondary transition-colors hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <textarea
          ref={textareaRef}
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 2000))}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canCompose) {
              window.location.href = mailto;
            }
          }}
          rows={4}
          aria-label="Feedback message"
          placeholder="What worked, what did not, or what you would want to see."
          className="mt-4 w-full resize-none rounded-md border bg-surface px-3 py-2 text-[13px] leading-relaxed text-primary outline-none placeholder:text-tertiary focus:border-hover"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className={cn("font-meta text-[10px] text-tertiary", overLimit && "text-red-400")}>
            {words}/{MAX_WORDS} words
          </span>
          <a
            href={canCompose ? mailto : undefined}
            aria-disabled={!canCompose}
            className={cn(
              "flex items-center gap-1.5 rounded-md border border-accent/50 px-3 py-1.5 text-[12.5px] text-accent transition-colors hover:bg-accent/10",
              !canCompose && "pointer-events-none opacity-40"
            )}
          >
            <Mail className="h-3.5 w-3.5" />
            Open email draft
          </a>
        </div>
        <p className="mt-3 font-meta text-[10px] text-tertiary">
          You can also email {site.email} directly.
        </p>
      </div>
    </div>
  );
}
