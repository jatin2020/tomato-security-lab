"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Phone,
  Receipt,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { api } from "@/lib/api";
import type { Order, OrderInvoice } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useLocation } from "@/context/LocationContext";
import { useNotifications } from "@/context/NotificationContext";
import { BrandLogo } from "@/components/BrandLogo";
import { InvoiceModal } from "@/components/InvoiceModal";
import { LiveMapTracker } from "@/components/LiveMapTracker";
import { VegBadge } from "@/components/VegBadge";

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export default function OrderTrackingPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;

  const { user, loading: authLoading, refreshUser } = useAuth();
  const { city, locality } = useLocation();
  const { refreshNotifications } = useNotifications();

  const [order, setOrder] = useState<Order | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState<number>(300);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [browserNotifPerm, setBrowserNotifPerm] = useState<string>("default");
  const [activeInvoice, setActiveInvoice] = useState<OrderInvoice | null>(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setBrowserNotifPerm(window.Notification.permission);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user || !orderId) return;
    let active = true;

    const loadOrder = async () => {
      try {
        const data = await api.getOrder(orderId, { city, locality });
        if (!active) return;
        setOrder((prev) => {
          if (prev && prev.status !== "DELIVERED" && data.status === "DELIVERED") {
            refreshNotifications();
          }
          return data;
        });
        setDisplaySeconds(data.remaining_seconds);
        setError(null);
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : "Order not found");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadOrder();
    const pollTimer = setInterval(loadOrder, 3000);
    return () => {
      active = false;
      clearInterval(pollTimer);
    };
  }, [orderId, user, authLoading, refreshNotifications, city, locality]);

  // Smooth 1-second local countdown between API polls
  useEffect(() => {
    if (!order || order.status === "DELIVERED" || order.status === "PENDING_PAYMENT") return;
    const tick = setInterval(() => {
      setDisplaySeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(tick);
  }, [order]);

  const requestPushPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await window.Notification.requestPermission();
    setBrowserNotifPerm(perm);
  };

  const handleOpenInvoice = async () => {
    if (!order?.invoice_ref) return;
    setInvoiceLoading(true);
    try {
      const inv = await api.getOrderInvoice(order.invoice_ref, { city, locality });
      setActiveInvoice(inv);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load invoice");
    } finally {
      setInvoiceLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    setCancelling(true);
    setError(null);
    try {
      const updated = await api.cancelOrder(order.id);
      setOrder(updated);
      await refreshUser();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not cancel order");
    } finally {
      setCancelling(false);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Log in to track your order</h1>
        <Link
          href={`/login?next=/orders/${orderId}`}
          className="inline-block mt-5 px-5 py-2.5 rounded-xl bg-tomato-500 text-white text-sm font-bold"
        >
          Log in
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="h-48 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Unable to load order</h1>
        <p className="text-sm text-slate-500 mt-2">{error}</p>
        <Link
          href="/orders"
          className="inline-block mt-5 px-5 py-2.5 rounded-xl bg-tomato-500 text-white text-sm font-bold"
        >
          Back to My Orders
        </Link>
      </div>
    );
  }

  const isDelivered = order.status === "DELIVERED";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-tomato-500"
        >
          <ArrowLeft className="w-4 h-4" />
          All Orders
        </Link>

        {!isDelivered && browserNotifPerm === "default" && (
          <button
            onClick={requestPushPermission}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100"
          >
            <BellRing className="w-3.5 h-3.5" />
            Enable Browser Delivery Alert
          </button>
        )}
      </div>

      {/* Live Status Banner */}
      <div
        className={`rounded-3xl p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isDelivered
            ? "bg-gradient-to-r from-emerald-600 to-teal-700"
            : "bg-gradient-to-r from-slate-900 via-slate-800 to-tomato-700"
        }`}
      >
        <div className="flex items-center gap-4">
          <BrandLogo
            src={order.restaurant_logo_url}
            alt={order.restaurant_name}
            sizeClass="w-16 h-16 ring-4 ring-white/20"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white/75">
              Order #{order.order_number} • {order.restaurant_name}
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5">
              {order.status_headline}
            </h1>
            <p className="text-xs text-white/80 mt-1">
              {isDelivered
                ? `Delivered at ${
                    order.delivered_at
                      ? new Date(order.delivered_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "just now"
                  }`
                : "Live delivery updates • Estimated arrival shown on the timer"}
            </p>
          </div>
        </div>

        <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl px-5 py-3 text-center shrink-0">
          {isDelivered ? (
            <div className="flex items-center gap-2 text-white font-extrabold">
              <CheckCircle2 className="w-6 h-6" />
              <span>DELIVERED</span>
            </div>
          ) : (
            <div>
              <p className="text-[11px] uppercase tracking-wider text-white/80 font-semibold">
                Arriving In
              </p>
              <p className="text-2xl font-black tabular-nums flex items-center justify-center gap-1.5 mt-0.5">
                <Clock className="w-5 h-5 text-amber-300" />
                {formatCountdown(displaySeconds)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Dummy Live Map */}
      <LiveMapTracker
        restaurantName={order.restaurant_name}
        restaurantLocality={order.restaurant_locality}
        deliveryAddress={order.delivery_address}
        progressPercent={order.progress_percent}
        status={order.status}
        riderName={order.rider_name}
      />

      {/* 5-Stage Progress Stepper */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <h2 className="text-base font-extrabold text-slate-900 mb-5 flex items-center gap-2">
          <Truck className="w-5 h-5 text-tomato-500" />
          Delivery Progress
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
          {order.stages.map((stage, idx) => (
            <div
              key={stage.key}
              className={`rounded-xl p-3.5 border transition-all ${
                stage.completed
                  ? "bg-emerald-50/70 border-emerald-200"
                  : stage.active
                  ? "bg-tomato-50 border-tomato-300 shadow-xs"
                  : "bg-slate-50 border-slate-200/70 opacity-70"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center ${
                    stage.completed
                      ? "bg-emerald-600 text-white"
                      : stage.active
                      ? "bg-tomato-500 text-white animate-pulse"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {stage.completed ? "✓" : idx + 1}
                </span>
                {stage.active && (
                  <span className="text-[10px] font-bold uppercase text-tomato-600">
                    Live
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-xs font-extrabold text-slate-900">{stage.label}</p>
              <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                {stage.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Rider + Receipt Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">
            Delivery Partner & Address
          </h2>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
            <div>
              <p className="font-bold text-sm text-slate-900">{order.rider_name}</p>
              <p className="text-xs text-slate-500">
                Two-Wheeler • {order.rider_vehicle}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
              <Phone className="w-3.5 h-3.5" />
              {order.rider_phone}
            </span>
          </div>

          <div className="text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-900">Delivering To</p>
            <p className="leading-relaxed">{order.delivery_address}</p>
            {order.delivery_instructions && (
              <p className="text-slate-500 italic">
                Note: {order.delivery_instructions}
              </p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-tomato-500" />
              Order Receipt
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              {order.payment_method} ({order.payment_status})
            </span>
          </div>

          <div className="space-y-2 pb-3 border-b border-slate-100">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-xs text-slate-700">
                <span className="flex items-center gap-2">
                  <VegBadge isVeg={item.is_veg} />
                  {item.quantity} × {item.title}
                </span>
                <span className="font-semibold">₹{item.price_inr * item.quantity}</span>
              </div>
            ))}
          </div>

          <div className="py-3 space-y-1.5 text-xs text-slate-500 border-b border-slate-100">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>₹{order.subtotal_inr}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery + Platform Fee</span>
              <span>₹{order.delivery_fee_inr + order.platform_fee_inr}</span>
            </div>
            <div className="flex justify-between">
              <span>GST</span>
              <span>₹{order.taxes_inr}</span>
            </div>
            {order.discount_inr > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Discount</span>
                <span>-₹{order.discount_inr}</span>
              </div>
            )}
            {order.wallet_used_inr > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Tomato Wallet</span>
                <span>-₹{order.wallet_used_inr}</span>
              </div>
            )}
          </div>

          <div className="pt-3 flex justify-between items-center font-extrabold text-slate-900">
            <span>Total</span>
            <span>₹{order.total_inr}</span>
          </div>

          {order.razorpay_payment_id && (
            <p className="mt-2 text-[11px] text-slate-400">
              Payment Reference: {order.razorpay_payment_id}
            </p>
          )}

          {order.invoice_ref && (
            <button
              type="button"
              disabled={invoiceLoading}
              onClick={handleOpenInvoice}
              className="mt-4 w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {invoiceLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-tomato-500" />
              )}
              View Tax Invoice
            </button>
          )}

          {["PENDING_PAYMENT", "CONFIRMED", "PREPARING"].includes(order.status) && (
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancelOrder}
              className="mt-2.5 w-full py-2.5 px-4 rounded-xl border border-red-200 hover:bg-red-50 text-xs font-bold text-red-600 inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {cancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Cancel Order
            </button>
          )}
        </div>
      </div>

      <InvoiceModal
        invoice={activeInvoice}
        city={city}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
}
