import type { ReactNode } from "react";
import { FiAlertCircle, FiInbox } from "react-icons/fi";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#d6dce6] bg-white px-6 py-12 text-center">
      <FiInbox className="h-7 w-7 text-[#94a3b8]" />
      <h3 className="mt-3 text-sm font-medium text-[#182233]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#64748b]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#f5c7c4] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
    >
      <div className="flex items-center gap-2">
        <FiAlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-[5px] border border-[#eab3af] bg-white px-2.5 py-1 text-xs font-medium text-[#991b1b] hover:bg-[#fff8f8] cursor-pointer"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function PaginationControls({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e7ee] px-4 py-3 text-xs text-[#64748b]">
      <span className="tabular-nums">
        Page {page} of {totalPages} · {total} records
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-[5px] border border-[#d6dce6] bg-white px-3 py-1.5 text-xs font-medium text-[#182233] disabled:opacity-45 hover:bg-[#f7f8fa] cursor-pointer disabled:cursor-not-allowed"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-[5px] border border-[#d6dce6] bg-white px-3 py-1.5 text-xs font-medium text-[#182233] disabled:opacity-45 hover:bg-[#f7f8fa] cursor-pointer disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );
}
