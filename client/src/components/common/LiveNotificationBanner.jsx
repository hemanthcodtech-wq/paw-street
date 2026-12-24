import React from 'react';
import { Bell, X } from 'lucide-react';

export default function LiveNotificationBanner({ toast, onDismiss, onOpen }) {
  if (!toast) return null;

  return (
    <div className="fixed top-4 right-4 z-[90] max-w-sm w-[calc(100%-2rem)] bg-slate-900 text-white rounded-2xl shadow-2xl border border-amber-400/40 p-3.5 flex items-start gap-3 animate-in slide-in-from-top-3 duration-200">
      <button
        type="button"
        onClick={() => {
          onDismiss?.();
          onOpen?.();
        }}
        className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0"
        aria-label="Open Notifications"
      >
        <Bell className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => {
          onDismiss?.();
          onOpen?.();
        }}
        className="flex-1 text-left min-w-0"
      >
        <p className="font-heading font-black text-xs text-amber-300 truncate">{toast.title}</p>
        {toast.body && (
          <p className="text-[11px] text-slate-200 mt-0.5 line-clamp-2 leading-snug">
            {toast.body}
          </p>
        )}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="p-1 text-slate-400 hover:text-white shrink-0"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
