"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, FileText, Package, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type { Order, OrderInvoice } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useLocation } from "@/context/LocationContext";
import { BrandLogo } from "@/components/BrandLogo";
import { InvoiceModal } from "@/components/InvoiceModal";
import { VegBadge } from "@/components/VegBadge";

export default function OrdersHistoryPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { replaceWithOrderItems } = useCart();
  const { city, locality } = useLocation();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeInvoice, setActiveInvoice] = useState<OrderInvoice | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    const fetchOrders = () => {
      api
        .getOrders({ city, locality })
        .then((list) => {
          if (active) setOrders(list);
        })
        .catch((err) => {
          if (active) setError(err?.message || "Failed to load orders");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    fetchOrders();
    const timer = setInterval(fetchOrders, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, authLoading, city, locality]);

  if (!authLoading && !user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold text-slate-900">Sign in to view your orders</h1>
        <p className="text-sm text-slate-500 mt-2">
          Track live deliveries and review every order you have placed in the past.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/login?next=/orders"
            className="px-5 py-2.5 rounded-xl bg-tomato-500 text-white text-sm font-bold"
          >
            Log in
          </Link>
          <Link
            href="/signup?next=/orders"
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-bold"
          >
            Sign up
          </Link>
        </div>
      </div>
    );
  }

  const activeOrders = orders.filter((o) =>
    ["CONFIRMED", "PREPARING", "PICKED_UP", "OUT_FOR_DELIVERY"].includes(o.status)
  );
  const pastOrders = orders.filter(
    (o) => !["CONFIRMED", "PREPARING", "PICKED_UP", "OUT_FOR_DELIVERY"].includes(o.status)
  );

  const handleReorder = (order: Order) => {
    const validItems = order.items
      .filter((i) => i.menu_item_id !== null)
      .map((i) => ({
        menu_item_id: i.menu_item_id as number,
        title: i.title,
        price_inr: i.price_inr,
        is_veg: i.is_veg,
        quantity: i.quantity,
      }));
    if (validItems.length === 0) {
      router.push(`/restaurants/${order.restaurant_slug}`);
      return;
    }
    replaceWithOrderItems(
      {
        id: order.restaurant_id,
        slug: order.restaurant_slug,
        name: order.restaurant_name,
        logo_url: order.restaurant_logo_url,
        locality: order.restaurant_locality,
      },
      validItems
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">My Orders</h1>
          <p className="text-xs text-slate-500 mt-1">
            Track active deliveries and reorder your past favorites
          </p>
        </div>
        <Link
          href="/"
          className="px-4 py-2 rounded-xl bg-tomato-500 hover:bg-tomato-600 text-white text-xs font-bold"
        >
          Order Food
        </Link>
      </div>

      {error && (
        <div className="mb-6 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900">No orders placed yet</h2>
          <p className="text-sm text-slate-500 mt-1">
            Browse restaurants and place your first order!
          </p>
          <Link
            href="/"
            className="inline-block mt-5 px-5 py-2.5 rounded-xl bg-tomato-500 text-white text-sm font-bold"
          >
            Explore Restaurants
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {activeOrders.length > 0 && (
            <section>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-tomato-600 mb-3 flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                Live Active Orders ({activeOrders.length})
              </h2>
              <div className="space-y-4">
                {activeOrders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border-2 border-tomato-200 p-5 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <BrandLogo
                          src={order.restaurant_logo_url}
                          alt={order.restaurant_name}
                          sizeClass="w-14 h-14"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-extrabold text-slate-900">
                              {order.restaurant_name}
                            </h3>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-tomato-50 text-tomato-600">
                              {order.status.replaceAll("_", " ")}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {order.order_number} • {order.status_headline}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-extrabold text-slate-900">₹{order.total_inr}</span>
                        <Link
                          href={`/orders/${order.id}`}
                          className="px-4 py-2 rounded-xl bg-tomato-500 hover:bg-tomato-600 text-white text-xs font-bold"
                        >
                          Track Live →
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 mb-3">
              Past Orders ({pastOrders.length})
            </h2>
            <div className="space-y-4">
              {pastOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-3.5">
                      <BrandLogo
                        src={order.restaurant_logo_url}
                        alt={order.restaurant_name}
                        sizeClass="w-14 h-14"
                      />
                      <div>
                        <Link
                          href={`/restaurants/${order.restaurant_slug}`}
                          className="font-extrabold text-slate-900 hover:text-tomato-500"
                        >
                          {order.restaurant_name}
                        </Link>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {order.restaurant_locality}, {city} • Order #{order.order_number}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {new Date(order.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg ${
                          order.status === "DELIVERED"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {order.status === "DELIVERED" && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {order.status.replaceAll("_", " ")}
                      </span>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                        {order.payment_method} ({order.payment_status})
                      </span>
                    </div>
                  </div>

                  <div className="py-3 space-y-1.5">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-xs text-slate-700">
                        <div className="flex items-center gap-2">
                          <VegBadge isVeg={item.is_veg} />
                          <span>
                            {item.quantity} × {item.title}
                          </span>
                        </div>
                        <span className="font-semibold">₹{item.price_inr * item.quantity}</span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-500">
                      Total Paid:{" "}
                      <span className="text-sm font-extrabold text-slate-900">
                        ₹{order.total_inr}
                      </span>
                      {order.razorpay_payment_id && (
                        <span className="ml-2 text-[11px] text-slate-400">
                          • Payment Ref: {order.razorpay_payment_id}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {order.invoice_ref && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const inv = await api.getOrderInvoice(order.invoice_ref, {
                                city,
                                locality,
                              });
                              setActiveInvoice(inv);
                            } catch (err: unknown) {
                              setError(
                                err instanceof Error ? err.message : "Could not load invoice"
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <FileText className="w-3.5 h-3.5 text-tomato-500" />
                          Invoice
                        </button>
                      )}
                      <Link
                        href={`/orders/${order.id}`}
                        className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        View Receipt
                      </Link>
                      <button
                        onClick={() => handleReorder(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-tomato-50 hover:bg-tomato-500 text-tomato-600 hover:text-white text-xs font-bold transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Reorder
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <InvoiceModal
        invoice={activeInvoice}
        city={city}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
}
