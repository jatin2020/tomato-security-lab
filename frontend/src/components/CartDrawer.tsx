"use client";

import React from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useLocation } from "@/context/LocationContext";
import { BrandLogo } from "./BrandLogo";
import { VegBadge } from "./VegBadge";

export function CartDrawer() {
  const { city } = useLocation();
  const {
    cart,
    isDrawerOpen,
    setDrawerOpen,
    totalItems,
    subtotalInr,
    updateQuantity,
    clearCart,
    pendingConflict,
    confirmReplaceCart,
    cancelReplaceCart,
  } = useCart();

  const deliveryFee = subtotalInr >= 299 || subtotalInr === 0 ? 0 : 29;
  const platformFee = subtotalInr === 0 ? 0 : 6;
  const taxes = Math.round(subtotalInr * 0.05);
  const grandTotal = subtotalInr + deliveryFee + platformFee + taxes;

  return (
    <>
      {/* Replace Cart Conflict Modal */}
      {pendingConflict && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Replace cart item?</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Your cart currently contains dishes from{" "}
              <span className="font-semibold text-slate-900">{cart.restaurant?.name}</span>.
              Do you want to clear your cart and add{" "}
              <span className="font-semibold text-slate-900">{pendingConflict.item.title}</span>{" "}
              from <span className="font-semibold text-slate-900">{pendingConflict.restaurant.name}</span>?
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={cancelReplaceCart}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                No, keep current
              </button>
              <button
                onClick={confirmReplaceCart}
                className="px-4 py-2 rounded-xl bg-tomato-500 hover:bg-tomato-600 text-white text-sm font-semibold"
              >
                Yes, replace cart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Cart Drawer */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-tomato-500" />
                <h2 className="text-lg font-bold text-slate-900">
                  Your Cart {totalItems > 0 && `(${totalItems})`}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {cart.items.length > 0 && (
                  <button
                    onClick={clearCart}
                    className="text-xs font-semibold text-slate-500 hover:text-red-600 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Close cart"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {cart.items.length === 0 || !cart.restaurant ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-20 h-20 rounded-full bg-tomato-50 text-tomato-500 flex items-center justify-center mb-4">
                  <ShoppingBag className="w-9 h-9" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Your cart is empty</h3>
                <p className="text-sm text-slate-500 mt-1 max-w-xs">
                  Explore restaurants on Tomato and add delicious dishes to get started.
                </p>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-tomato-500 hover:bg-tomato-600 text-white text-sm font-semibold"
                >
                  Browse Restaurants
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  <Link
                    href={`/restaurants/${cart.restaurant.slug}`}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:bg-slate-100/70 transition-colors"
                  >
                    <BrandLogo
                      src={cart.restaurant.logo_url}
                      alt={cart.restaurant.name}
                      sizeClass="w-11 h-11"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">
                        {cart.restaurant.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {cart.restaurant.locality}, {city}
                      </p>
                    </div>
                  </Link>

                  <div className="divide-y divide-slate-100">
                    {cart.items.map((item) => (
                      <div key={item.menu_item_id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-1">
                            <VegBadge isVeg={item.is_veg} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 leading-snug">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">₹{item.price_inr}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="inline-flex items-center rounded-lg border border-tomato-500/40 bg-tomato-50">
                            <button
                              onClick={() => updateQuantity(item.menu_item_id, -1)}
                              className="p-1.5 text-tomato-600 hover:bg-tomato-100 rounded-l-lg"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-bold text-tomato-600">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => updateQuantity(item.menu_item_id, 1)}
                              className="p-1.5 text-tomato-600 hover:bg-tomato-100 rounded-r-lg"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-sm font-semibold text-slate-900 w-14 text-right">
                            ₹{item.price_inr * item.quantity}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Mini Bill Preview */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Item Total</span>
                      <span>₹{subtotalInr}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Delivery Fee {subtotalInr >= 299 ? "(Free above ₹299)" : ""}</span>
                      <span className={deliveryFee === 0 ? "text-emerald-600 font-semibold" : ""}>
                        {deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Platform Fee</span>
                      <span>₹{platformFee}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>GST (5%)</span>
                      <span>₹{taxes}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                      <span>To Pay</span>
                      <span>₹{grandTotal}</span>
                    </div>
                  </div>
                </div>

                <div className="p-5 border-t border-slate-200 bg-white">
                  <Link
                    href="/checkout"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full py-3.5 px-5 rounded-xl bg-tomato-500 hover:bg-tomato-600 text-white font-bold text-sm flex items-center justify-between shadow-lg shadow-tomato-500/20 transition-colors"
                  >
                    <span>Proceed to Checkout</span>
                    <span>₹{grandTotal} →</span>
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
