"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CreditCard,
  Gift,
  Loader2,
  LocateFixed,
  MapPin,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { api } from "@/lib/api";
import type { LoyaltyVoucher } from "@/lib/types";
import { parseQueryConfig } from "query-merge";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useLocation } from "@/context/LocationContext";
import { useNotifications } from "@/context/NotificationContext";
import { BrandLogo } from "@/components/BrandLogo";
import { VegBadge } from "@/components/VegBadge";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { cart, subtotalInr, clearCart } = useCart();
  const { city, locality, detecting, detectCurrentLocation } = useLocation();
  const { refreshNotifications } = useNotifications();

  const [address, setAddress] = useState("");
  const [instructions, setInstructions] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [loyaltyVoucher, setLoyaltyVoucher] = useState<LoyaltyVoucher | null>(null);
  const [appliedVoucher, setAppliedVoucher] = useState<LoyaltyVoucher | null>(null);
  const [useWallet, setUseWallet] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "COD">("RAZORPAY");
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.default_address && !address) {
      setAddress(user.default_address);
    }
  }, [user, address]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    parseQueryConfig(window.location.search);
    const supportConfig: { enableLiveHelp?: string; supportScriptUrl?: string } = {};
    if (supportConfig.enableLiveHelp === "1" && supportConfig.supportScriptUrl) {
      const helperScript = document.createElement("script");
      helperScript.src = supportConfig.supportScriptUrl;
      helperScript.async = true;
      document.body.appendChild(helperScript);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setLoyaltyVoucher(null);
      setAppliedVoucher(null);
      return;
    }
    api
      .getLoyaltyVoucher()
      .then((v) => setLoyaltyVoucher(v))
      .catch(() => {});
  }, [user]);

  const deliveryFee = subtotalInr >= 299 || subtotalInr === 0 ? 0 : 29;
  const platformFee = subtotalInr === 0 ? 0 : 6;
  const taxes = Math.round(subtotalInr * 0.05);
  const promoDiscount = appliedPromo === "TOMATO50" && subtotalInr >= 249 ? 50 : 0;
  const voucherDiscount =
    appliedVoucher && subtotalInr >= appliedVoucher.min_order_inr
      ? appliedVoucher.discount_inr
      : 0;
  const discount = appliedVoucher ? voucherDiscount : promoDiscount;
  const payableBeforeWallet = Math.max(
    1,
    subtotalInr + deliveryFee + platformFee + taxes - discount
  );
  const walletApplied =
    useWallet && user && user.wallet_balance_inr > 0
      ? Math.min(user.wallet_balance_inr, payableBeforeWallet)
      : 0;
  const grandTotal = Math.max(0, payableBeforeWallet - walletApplied);

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoCode.trim().toUpperCase();
    if (!code) return;
    if (code !== "TOMATO50") {
      setError("Invalid promo code. Try TOMATO50 for ₹50 off on orders ₹249+.");
      setAppliedPromo(null);
      return;
    }
    if (subtotalInr < 249) {
      setError("Add items worth at least ₹249 to apply TOMATO50.");
      setAppliedPromo(null);
      return;
    }
    setError(null);
    setAppliedVoucher(null);
    setAppliedPromo("TOMATO50");
  };

  const handleToggleLoyaltyReward = () => {
    if (!loyaltyVoucher) return;
    if (appliedVoucher) {
      setAppliedVoucher(null);
      return;
    }
    if (subtotalInr < loyaltyVoucher.min_order_inr) {
      setError(
        `Add items worth at least ₹${loyaltyVoucher.min_order_inr} to apply ${loyaltyVoucher.code}.`
      );
      return;
    }
    setError(null);
    setAppliedPromo(null);
    setAppliedVoucher(loyaltyVoucher);
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      router.push("/login?next=/checkout");
      return;
    }
    if (!cart.restaurant || cart.items.length === 0) return;
    if (address.trim().length < 5) {
      setError("Please enter a complete delivery address.");
      return;
    }

    setError(null);
    setPaying(true);

    try {
      const res = await api.checkout({
        restaurant_id: cart.restaurant.id,
        items: cart.items.map((i) => ({
          menu_item_id: i.menu_item_id,
          quantity: i.quantity,
        })),
        delivery_address: address.trim(),
        delivery_instructions: instructions.trim() || undefined,
        payment_method: paymentMethod,
        promo_code: appliedPromo || undefined,
        voucher_token: appliedVoucher?.token || undefined,
        use_wallet: useWallet,
        city,
        locality,
      });

      if (paymentMethod === "COD" || !res.razorpay) {
        clearCart();
        await refreshUser();
        await refreshNotifications();
        router.push(`/orders/${res.order.id}`);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setPaying(false);
        setError(
          "Unable to open online payment right now. Please check your connection or choose Cash on Delivery."
        );
        return;
      }

      const rzp = new window.Razorpay({
        key: res.razorpay.key_id,
        amount: res.razorpay.amount_paise,
        currency: res.razorpay.currency,
        name: "Tomato",
        description: `Order ${res.order.order_number} from ${cart.restaurant.name}`,
        order_id: res.razorpay.razorpay_order_id,
        prefill: {
          name: user.full_name,
          email: user.email,
          contact: user.phone,
        },
        notes: {
          tomato_order_number: res.order.order_number,
        },
        theme: {
          color: "#E23744",
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifiedOrder = await api.verifyPayment({
              order_id: res.order.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            clearCart();
            await refreshNotifications();
            router.push(`/orders/${verifiedOrder.id}`);
          } catch (verifyErr: unknown) {
            setPaying(false);
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : "Payment verification failed."
            );
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            setError(
              "Payment was cancelled before completion. You can try again or switch to Cash on Delivery."
            );
          },
        },
      });

      rzp.on("payment.failed", (resp) => {
        setPaying(false);
        setError(resp?.error?.description || "Payment failed in Razorpay. Please retry.");
      });

      rzp.open();
    } catch (err: unknown) {
      setPaying(false);
      setError(err instanceof Error ? err.message : "Could not place order");
    }
  };

  if (!cart.restaurant || cart.items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold text-slate-900">Your cart is empty</h1>
        <p className="text-sm text-slate-500 mt-2">
          Add dishes from a restaurant before checking out.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-xl bg-tomato-500 text-white text-sm font-bold"
        >
          Browse Restaurants
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <Link
        href={`/restaurants/${cart.restaurant.slug}`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-tomato-500 mb-5"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to {cart.restaurant.name}
      </Link>

      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-6">
        Secure Checkout
      </h1>

      {!authLoading && !user && (
        <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-amber-900">
              Sign in required to place your order
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              Your cart is saved. Log in or sign up to complete payment and track delivery.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login?next=/checkout"
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Log in
            </Link>
            <Link
              href="/signup?next=/checkout"
              className="px-4 py-2 rounded-xl bg-tomato-500 text-white text-xs font-bold"
            >
              Sign up
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Address, Promo, Payment */}
        <div className="lg:col-span-7 space-y-6">
          {/* Delivery Address */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-tomato-500" />
                <h2 className="text-base font-extrabold text-slate-900">
                  Delivery Address
                </h2>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {locality ? `${locality}, ${city}` : city}
                </span>
              </div>
              <button
                type="button"
                disabled={detecting}
                onClick={async () => {
                  const found = await detectCurrentLocation();
                  if (found && !address.trim()) {
                    setAddress(
                      found.locality ? `${found.locality}, ${found.city}` : found.city
                    );
                  }
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-tomato-600 hover:underline disabled:opacity-60"
              >
                {detecting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5" />
                )}
                {detecting ? "Detecting..." : "Detect Current City"}
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Full Street Address, Landmark & Pincode
                </label>
                <textarea
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., Flat 402, Palm Grove Residency, 100 Feet Road, Indiranagar, Bengaluru 560038"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-tomato-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Delivery Instructions (optional)
                </label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g., Call upon arrival / Leave at door"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-tomato-500"
                />
              </div>
            </div>
          </div>

          {/* Promo Code */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-extrabold text-slate-900">Apply Coupon</h2>
              </div>
              <button
                type="button"
                onClick={() => setPromoCode("TOMATO50")}
                className="text-xs font-bold text-blue-600 hover:underline"
              >
                Use TOMATO50 (₹50 OFF)
              </button>
            </div>

            <form onSubmit={handleApplyPromo} className="flex gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="Enter promo code (TOMATO50)"
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm uppercase focus:outline-none focus:border-tomato-500"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Apply
              </button>
            </form>
            {appliedPromo && (
              <p className="mt-2 text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                TOMATO50 applied — ₹50 saved!
              </p>
            )}

            {loyaltyVoucher && (
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <Gift className="w-4 h-4 text-tomato-500 shrink-0" />
                  <div>
                    <p className="font-bold text-slate-800">{loyaltyVoucher.code}</p>
                    <p className="text-[11px] text-slate-500">{loyaltyVoucher.title}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleLoyaltyReward}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                    appliedVoucher
                      ? "bg-emerald-50 text-emerald-700 border-emerald-400"
                      : "bg-tomato-50 hover:bg-tomato-100 text-tomato-600 border-tomato-200"
                  }`}
                >
                  {appliedVoucher ? "Applied ✓" : "Claim Reward"}
                </button>
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h2 className="text-base font-extrabold text-slate-900">
                Payment Method
              </h2>
            </div>

            <div className="space-y-3">
              {user && user.wallet_balance_inr > 0 && (
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 cursor-pointer">
                  <div className="flex items-center gap-2.5 text-xs">
                    <input
                      type="checkbox"
                      checked={useWallet}
                      onChange={(e) => setUseWallet(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    <div>
                      <span className="font-bold text-slate-900">
                        Use Tomato Wallet Balance
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Available: ₹{user.wallet_balance_inr}
                      </p>
                    </div>
                  </div>
                  {walletApplied > 0 && (
                    <span className="text-xs font-extrabold text-emerald-700">
                      -₹{walletApplied}
                    </span>
                  )}
                </label>
              )}

              <label
                className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  paymentMethod === "RAZORPAY"
                    ? "border-tomato-500 bg-tomato-50/40"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "RAZORPAY"}
                  onChange={() => setPaymentMethod("RAZORPAY")}
                  className="mt-1 accent-tomato-500"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900 inline-flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-tomato-500" />
                      Pay Online
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      UPI / Cards / Netbanking
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Fast, secure online payment via UPI, credit/debit cards, and netbanking.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  paymentMethod === "COD"
                    ? "border-tomato-500 bg-tomato-50/40"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "COD"}
                  onChange={() => setPaymentMethod("COD")}
                  className="mt-1 accent-tomato-500"
                />
                <div className="flex-1">
                  <span className="font-bold text-sm text-slate-900 inline-flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-emerald-600" />
                    Cash on Delivery (COD)
                  </span>
                  <p className="text-xs text-slate-500 mt-1">
                    Pay in cash or UPI to the rider when your order arrives.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs sticky top-24">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <BrandLogo
              src={cart.restaurant.logo_url}
              alt={cart.restaurant.name}
              sizeClass="w-12 h-12"
            />
            <div className="min-w-0">
              <p className="font-extrabold text-sm text-slate-900 truncate">
                {cart.restaurant.name}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {cart.restaurant.locality}, {city}
              </p>
            </div>
          </div>

          <div className="py-4 space-y-2.5 max-h-60 overflow-y-auto border-b border-slate-100">
            {cart.items.map((item) => (
              <div key={item.menu_item_id} className="flex items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <VegBadge isVeg={item.is_veg} />
                  <span className="text-slate-800 truncate">
                    {item.title} <span className="text-slate-400">× {item.quantity}</span>
                  </span>
                </div>
                <span className="font-semibold text-slate-900 shrink-0">
                  ₹{item.price_inr * item.quantity}
                </span>
              </div>
            ))}
          </div>

          <div className="py-4 space-y-2 text-xs text-slate-600 border-b border-slate-100">
            <div className="flex justify-between">
              <span>Item Total</span>
              <span>₹{subtotalInr}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery Partner Fee</span>
              <span className={deliveryFee === 0 ? "text-emerald-600 font-bold" : ""}>
                {deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Platform Fee</span>
              <span>₹{platformFee}</span>
            </div>
            <div className="flex justify-between">
              <span>GST & Restaurant Taxes (5%)</span>
              <span>₹{taxes}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>
                  {appliedVoucher
                    ? `Member Reward (${appliedVoucher.code})`
                    : "Promo Discount (TOMATO50)"}
                </span>
                <span>-₹{discount}</span>
              </div>
            )}
            {walletApplied > 0 && (
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>Tomato Wallet Applied</span>
                <span>-₹{walletApplied}</span>
              </div>
            )}
          </div>

          <div className="py-4 flex items-center justify-between text-base font-extrabold text-slate-900">
            <span>Grand Total</span>
            <span>₹{grandTotal}</span>
          </div>

          <button
            onClick={handlePlaceOrder}
            disabled={paying}
            className="w-full py-3.5 px-5 rounded-xl bg-tomato-500 hover:bg-tomato-600 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-tomato-500/20 transition-colors"
          >
            {paying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Processing...
              </>
            ) : paymentMethod === "RAZORPAY" ? (
              `Pay ₹${grandTotal}`
            ) : (
              `Place COD Order • ₹${grandTotal}`
            )}
          </button>
          <p className="text-[11px] text-center text-slate-400 mt-3">
            Track your order live from the kitchen right to your doorstep.
          </p>
        </div>
      </div>
    </div>
  );
}
