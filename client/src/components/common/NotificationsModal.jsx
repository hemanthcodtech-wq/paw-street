import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Bell, X, Trash2 } from 'lucide-react';

function SwipeableNotificationItem({ notification, onDelete, variant = 'customer' }) {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef(0);
  const pointerDownRef = useRef(false);

  const n = notification;
  const notifId = n._id || n.id;

  const reasonText =
    variant === 'vendor'
      ? n.reason || (String(n.body || '').match(/Reason:\s*(.+)$/is)?.[1]?.trim() || '')
      : '';
  const cleanBody = reasonText
    ? String(n.body || '').replace(/\n?Reason:\s*[\s\S]*$/i, '').trim()
    : n.body || n.message || '';

  const handleStart = (clientX) => {
    pointerDownRef.current = true;
    startXRef.current = clientX;
    setIsDragging(true);
  };

  const handleMove = (clientX) => {
    if (!pointerDownRef.current) return;
    const dx = clientX - startXRef.current;
    setOffsetX(Math.max(-180, Math.min(180, dx)));
  };

  const handleEnd = () => {
    if (!pointerDownRef.current) return;
    pointerDownRef.current = false;
    setIsDragging(false);
    if (Math.abs(offsetX) >= 90 && notifId) {
      const dir = offsetX > 0 ? 1 : -1;
      setOffsetX(dir * 320);
      setTimeout(() => onDelete(notifId), 150);
    } else {
      setOffsetX(0);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl bg-rose-500 select-none">
      {/* Red delete background revealed on swipe */}
      <div className="absolute inset-0 flex items-center justify-between px-4 text-white text-xs font-extrabold pointer-events-none">
        <span className="flex items-center gap-1">
          <Trash2 className="w-4 h-4" />
          <span>Delete</span>
        </span>
        <span className="flex items-center gap-1">
          <span>Delete</span>
          <Trash2 className="w-4 h-4" />
        </span>
      </div>

      {/* Foreground notification card */}
      <div
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: isDragging ? 'none' : 'transform 180ms ease-out',
          touchAction: 'pan-y'
        }}
        onTouchStart={(e) => handleStart(e.touches[0].clientX)}
        onTouchMove={(e) => handleMove(e.touches[0].clientX)}
        onTouchEnd={handleEnd}
        onMouseDown={(e) => {
          if (e.target.closest('button')) return;
          handleStart(e.clientX);
        }}
        onMouseMove={(e) => {
          if (pointerDownRef.current) handleMove(e.clientX);
        }}
        onMouseUp={handleEnd}
        onMouseLeave={() => {
          if (pointerDownRef.current) handleEnd();
        }}
        className={`relative p-3.5 rounded-2xl border text-xs space-y-1.5 cursor-grab active:cursor-grabbing ${
          n.type === 'listing_removed'
            ? 'bg-rose-50 border-rose-200'
            : !n.read
            ? 'bg-amber-50 border-amber-200'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-black text-slate-900 leading-snug">{n.title}</p>
          <div className="flex items-center gap-1.5 shrink-0">
            {n.createdAt && (
              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                {new Date(n.createdAt).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                  timeZone: 'Asia/Kolkata'
                })}
              </span>
            )}
            {notifId && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(notifId);
                }}
                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-100/70 rounded-lg transition-colors"
                title="Delete notification"
                aria-label="Delete notification"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {cleanBody && (
          <p className="text-slate-600 whitespace-pre-line break-words leading-relaxed">{cleanBody}</p>
        )}

        {reasonText && (
          <div className="bg-rose-100/80 border border-rose-200 rounded-xl px-3 py-2 text-rose-900">
            <span className="text-[10px] font-black uppercase block text-rose-700">Reason</span>
            <span className="font-bold">{reasonText}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function NotificationsModal({
  isOpen,
  onClose,
  title = 'Notifications',
  emptySubtitle = 'Order updates, refunds & offers appear here.',
  notifications = [],
  onDeleteOne,
  onClearAll,
  variant = 'customer'
}) {
  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[#FFB703] shrink-0" />
            <h3 className="font-heading font-black text-sm truncate">{title}</h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {notifications.length > 0 && onClearAll && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 font-extrabold text-[11px] rounded-lg flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear All</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hint */}
        {notifications.length > 0 && (
          <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 text-center shrink-0">
            Swipe left or right (or tap trash icon) to delete a notification
          </div>
        )}

        {/* List */}
        <div className="p-3 sm:p-4 overflow-y-auto overscroll-contain space-y-2.5 flex-1">
          {notifications.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500 space-y-1">
              <p className="font-bold text-slate-700">No Notifications Yet</p>
              <p>{emptySubtitle}</p>
            </div>
          ) : (
            notifications.map((n, idx) => (
              <SwipeableNotificationItem
                key={n._id || n.id || idx}
                notification={n}
                onDelete={onDeleteOne}
                variant={variant}
              />
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
