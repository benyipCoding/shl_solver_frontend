"use client";

import React, {
  ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

interface KaratTooltipProps {
  title?: string;
  content: ReactNode;
  meta?: ReactNode;
  placement?: "top" | "bottom";
  delayMs?: number;
  maxWidthClass?: string;
  className?: string;
  style?: React.CSSProperties;
  children: ReactNode;
}

interface Coords {
  top: number;
  left: number;
  arrowLeft: number;
  resolvedPlacement: "top" | "bottom";
}

export function KaratTooltip({
  title,
  content,
  meta,
  placement = "top",
  delayMs = 120,
  maxWidthClass = "max-w-[290px]",
  className = "inline-flex",
  style,
  children,
}: KaratTooltipProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleOpen = useCallback(() => {
    clearTimer();
    if (delayMs <= 0) {
      setOpen(true);
    } else {
      timerRef.current = setTimeout(() => setOpen(true), delayMs);
    }
  }, [clearTimer, delayMs]);

  const handleClose = useCallback(() => {
    clearTimer();
    setOpen(false);
  }, [clearTimer]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tipEl = tooltipRef.current;
    if (!triggerEl || !tipEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const gap = 10;
    const margin = 12;

    let resolvedPlacement: "top" | "bottom" = placement;
    if (placement === "top" && rect.top - tipRect.height - gap < margin) {
      resolvedPlacement = "bottom";
    } else if (
      placement === "bottom" &&
      rect.bottom + tipRect.height + gap > window.innerHeight - margin
    ) {
      resolvedPlacement = "top";
    }

    const top =
      resolvedPlacement === "top"
        ? rect.top - tipRect.height - gap
        : rect.bottom + gap;

    const triggerCenterX = rect.left + rect.width / 2;
    const rawLeft = triggerCenterX - tipRect.width / 2;
    const left = Math.max(
      margin,
      Math.min(window.innerWidth - tipRect.width - margin, rawLeft)
    );
    const arrowLeft = Math.max(
      16,
      Math.min(tipRect.width - 16, triggerCenterX - left)
    );

    setCoords({ top, left, arrowLeft, resolvedPlacement });
  }, [placement]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition, title, content, meta]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => handleClose();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, handleClose]);

  const portalNode =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: "fixed",
              top: coords ? `${coords.top}px` : "-9999px",
              left: coords ? `${coords.left}px` : "-9999px",
              opacity: coords ? 1 : 0,
              transform: coords
                ? "translateY(0)"
                : placement === "top"
                  ? "translateY(4px)"
                  : "translateY(-4px)",
            }}
            className={`z-[9999] pointer-events-none ${maxWidthClass} rounded-xl border border-slate-700/90 dark:border-slate-600/80 bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-md px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 shadow-2xl shadow-slate-950/40 transition-[opacity,transform] duration-150 ease-out`}
          >
            {title && (
              <div className="font-semibold text-white mb-1">{title}</div>
            )}
            <div className="text-slate-200/95">{content}</div>
            {meta && (
              <div className="mt-2 pt-2 border-t border-slate-700/80 text-sm text-indigo-300 font-medium">
                {meta}
              </div>
            )}
            {coords && (
              <span
                style={{ left: `${coords.arrowLeft}px` }}
                className={`absolute -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-slate-900/95 dark:bg-slate-800/95 border-slate-700/90 dark:border-slate-600/80 ${
                  coords.resolvedPlacement === "top"
                    ? "-bottom-[5px] border-r border-b"
                    : "-top-[5px] border-l border-t"
                }`}
              />
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <div
      ref={triggerRef}
      className={className}
      style={style}
      onMouseEnter={handleOpen}
      onMouseLeave={handleClose}
      onFocus={handleOpen}
      onBlur={handleClose}
    >
      {children}
      {portalNode}
    </div>
  );
}

interface InfoTooltipProps {
  title?: string;
  content: ReactNode;
  meta?: ReactNode;
  placement?: "top" | "bottom";
  ariaLabel?: string;
}

export function InfoTooltip({
  title,
  content,
  meta,
  placement = "top",
  ariaLabel = "查看说明",
}: InfoTooltipProps) {
  return (
    <KaratTooltip
      title={title}
      content={content}
      meta={meta}
      placement={placement}
      delayMs={50}
      className="inline-flex items-center"
    >
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={(e) => e.preventDefault()}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-slate-400 hover:text-indigo-500 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-indigo-500/10 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-help"
      >
        <Info className="w-4 h-4" />
      </button>
    </KaratTooltip>
  );
}
