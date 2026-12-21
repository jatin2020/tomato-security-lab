"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { CheckCircle2, X } from "lucide-react";
import { api } from "@/lib/api";
import type { AppNotification } from "@/lib/types";
import { useAuth } from "./AuthContext";

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markAsRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activeToasts, setActiveToasts] = useState<AppNotification[]>([]);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const initializedRef = useRef(false);

  const triggerToast = useCallback((notif: AppNotification) => {
    setActiveToasts((prev) =>
      prev.some((t) => t.id === notif.id) ? prev : [notif, ...prev].slice(0, 3)
    );
    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      window.Notification.permission === "granted"
    ) {
      new window.Notification(notif.title, { body: notif.message });
    }
    setTimeout(() => {
      setActiveToasts((prev) => prev.filter((t) => t.id !== notif.id));
    }, 9000);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      initializedRef.current = false;
      seenIdsRef.current.clear();
      return;
    }
    try {
      const list = await api.getNotifications();
      setNotifications(list);
      if (!initializedRef.current) {
        list.forEach((n) => seenIdsRef.current.add(n.id));
        initializedRef.current = true;
      } else {
        for (const n of list) {
          if (!seenIdsRef.current.has(n.id)) {
            seenIdsRef.current.add(n.id);
            if (!n.is_read) {
              triggerToast(n);
            }
          }
        }
      }
    } catch {
      // ignore transient polling failure
    }
  }, [user, triggerToast]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      initializedRef.current = false;
      seenIdsRef.current.clear();
      return;
    }
    refreshNotifications();
    const timer = setInterval(refreshNotifications, 5000);
    return () => clearInterval(timer);
  }, [user, refreshNotifications]);

  const markAsRead = useCallback(async (id: number) => {
    await api.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  }, []);

  const markAllRead = useCallback(async () => {
    await api.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, refreshNotifications, markAsRead, markAllRead }}
    >
      {children}

      {/* Floating 5-minute delivery & order confirmation toast stack */}
      {activeToasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-3 max-w-sm w-full px-4 sm:px-0">
          {activeToasts.map((toast) => (
            <div
              key={toast.id}
              className="bg-white border border-emerald-200 shadow-2xl rounded-2xl p-4 flex items-start gap-3 animate-in slide-in-from-bottom-4"
            >
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-900">{toast.title}</p>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{toast.message}</p>
                {toast.order_id && (
                  <Link
                    href={`/orders/${toast.order_id}`}
                    onClick={() => {
                      markAsRead(toast.id);
                      setActiveToasts((prev) => prev.filter((t) => t.id !== toast.id));
                    }}
                    className="inline-block mt-2 text-xs font-semibold text-tomato-500 hover:text-tomato-600"
                  >
                    View Order →
                  </Link>
                )}
              </div>
              <button
                onClick={() => setActiveToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="text-slate-400 hover:text-slate-600 p-1"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used inside NotificationProvider");
  return ctx;
}
