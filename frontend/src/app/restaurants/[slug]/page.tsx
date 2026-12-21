"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Leaf,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
} from "lucide-react";
import { api } from "@/lib/api";
import type { MenuItem, RestaurantDetail } from "@/lib/types";
import { useCart } from "@/context/CartContext";
import { useLocation } from "@/context/LocationContext";
import { BrandLogo } from "@/components/BrandLogo";
import { VegBadge } from "@/components/VegBadge";

export default function RestaurantDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { city, locality } = useLocation();

  const {
    cart,
    totalItems,
    subtotalInr,
    addItem,
    updateQuantity,
    getItemQuantity,
    setDrawerOpen,
  } = useCart();

  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [menuSearch, setMenuSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>("ALL");

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    api
      .getRestaurant(slug, { city, locality })
      .then((data) => {
        setRestaurant(data);
        setActiveCategory("ALL");
      })
      .catch((err) => setError(err?.message || "Failed to load menu"))
      .finally(() => setLoading(false));
  }, [slug, city, locality]);

  const filteredItems = useMemo(() => {
    if (!restaurant) return [];
    const needle = menuSearch.trim().toLowerCase();
    return restaurant.menu_items.filter((item) => {
      if (vegOnly && !item.is_veg) return false;
      if (activeCategory !== "ALL" && item.category !== activeCategory) return false;
      if (
        needle &&
        !item.title.toLowerCase().includes(needle) &&
        !item.category.toLowerCase().includes(needle) &&
        !item.description.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });
  }, [restaurant, menuSearch, vegOnly, activeCategory]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, MenuItem[]>();
    for (const item of filteredItems) {
      const arr = groups.get(item.category) || [];
      arr.push(item);
      groups.set(item.category, arr);
    }
    return Array.from(groups.entries());
  }, [filteredItems]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="h-44 rounded-3xl bg-slate-200 animate-pulse" />
        <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Restaurant not found</h1>
        <p className="text-sm text-slate-500 mt-2">{error || "Please try another restaurant."}</p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-xl bg-tomato-500 text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
      </div>
    );
  }

  const restaurantRef = {
    id: restaurant.id,
    slug: restaurant.slug,
    name: restaurant.name,
    logo_url: restaurant.logo_url,
    locality: restaurant.locality,
  };

  return (
    <div className="pb-28">
      {/* Restaurant Hero Header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-tomato-500 mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            All Restaurants
          </Link>

          <div
            className="rounded-3xl p-6 sm:p-8 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-6"
            style={{
              background: `linear-gradient(135deg, ${restaurant.accent_color} 0%, #1c1c1c 100%)`,
            }}
          >
            <div className="flex items-center gap-5">
              <BrandLogo
                src={restaurant.logo_url}
                alt={restaurant.name}
                sizeClass="w-24 h-24 ring-4 ring-white/25"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    {restaurant.name}
                  </h1>
                  {restaurant.is_pure_veg && (
                    <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-100">
                      Pure Veg
                    </span>
                  )}
                </div>
                <p className="text-sm text-white/85 mt-1">{restaurant.tagline}</p>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-white/90">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-tomato-300" />
                    {restaurant.locality}, {restaurant.city}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-300" />
                    {restaurant.delivery_time_mins} mins
                  </span>
                  <span>₹{restaurant.cost_for_two} for two</span>
                </div>
              </div>
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 bg-white/10 backdrop-blur-md rounded-2xl px-4 py-3 border border-white/15 shrink-0">
              <div className="inline-flex items-center gap-1.5 bg-emerald-600 text-white text-sm font-bold px-3 py-1 rounded-lg">
                <span>{restaurant.rating.toFixed(1)}</span>
                <Star className="w-3.5 h-3.5 fill-white" />
              </div>
              <span className="text-xs text-white/80 font-medium">
                {restaurant.review_count.toLocaleString()}+ ratings
              </span>
            </div>
          </div>

          {restaurant.offer_text && (
            <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
              <Tag className="w-4 h-4 text-blue-600" />
              <span>{restaurant.offer_text}</span>
              <span className="text-blue-500 font-normal">• Plus use code TOMATO50 on ₹249+</span>
            </div>
          )}
        </div>
      </div>

      {/* Menu Controls & List */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
            <Search className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder={`Search within ${restaurant.name}...`}
              className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setVegOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                vegOnly
                  ? "bg-emerald-50 text-emerald-700 border-emerald-500"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Leaf className="w-3.5 h-3.5" />
              Veg Only
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="mt-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setActiveCategory("ALL")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${
              activeCategory === "ALL"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
            }`}
          >
            All ({restaurant.menu_items.length})
          </button>
          {restaurant.categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${
                activeCategory === cat
                  ? "bg-tomato-500 text-white border-tomato-500"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Grouped Menu Items */}
        <div className="mt-6 space-y-8">
          {groupedItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <p className="font-bold text-slate-900">No dishes match your filter</p>
              <button
                onClick={() => {
                  setMenuSearch("");
                  setVegOnly(false);
                  setActiveCategory("ALL");
                }}
                className="mt-3 text-xs font-bold text-tomato-500 hover:underline"
              >
                Show all items
              </button>
            </div>
          ) : (
            groupedItems.map(([category, items]) => (
              <section key={category}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {category}{" "}
                    <span className="text-sm font-semibold text-slate-400">
                      ({items.length})
                    </span>
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {items.map((item) => {
                    const qty = getItemQuantity(item.id);
                    return (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-start justify-between gap-4 hover:border-slate-300 transition-colors shadow-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <VegBadge isVeg={item.is_veg} size="md" />
                            {item.is_bestseller && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                <Sparkles className="w-2.5 h-2.5" />
                                Bestseller
                              </span>
                            )}
                          </div>

                          <h3 className="mt-2 font-bold text-slate-900 text-sm sm:text-base leading-snug">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-sm font-extrabold text-slate-900">
                            ₹{item.price_inr}
                          </p>
                          <p className="mt-1.5 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        <div className="shrink-0 flex flex-col items-end justify-between h-full">
                          <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                            ★ {item.rating.toFixed(1)}
                          </span>

                          <div className="mt-6">
                            {qty === 0 ? (
                              <button
                                onClick={() => addItem(restaurantRef, item)}
                                className="px-5 py-2 rounded-xl border border-tomato-500/40 bg-tomato-50 hover:bg-tomato-500 text-tomato-600 hover:text-white text-xs font-extrabold uppercase tracking-wide transition-colors shadow-xs"
                              >
                                Add +
                              </button>
                            ) : (
                              <div className="inline-flex items-center rounded-xl bg-tomato-500 text-white shadow-sm">
                                <button
                                  onClick={() => updateQuantity(item.id, -1)}
                                  className="px-2.5 py-2 hover:bg-tomato-600 rounded-l-xl"
                                  aria-label="Remove one"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="px-2.5 text-xs font-extrabold">{qty}</span>
                                <button
                                  onClick={() => updateQuantity(item.id, 1)}
                                  className="px-2.5 py-2 hover:bg-tomato-600 rounded-r-xl"
                                  aria-label="Add one"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </div>

      {/* Sticky Bottom Cart Bar */}
      {totalItems > 0 && cart.restaurant && (
        <div className="fixed bottom-4 left-0 right-0 z-30 px-4 pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto bg-emerald-700 text-white rounded-2xl shadow-2xl px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <ShoppingBag className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-extrabold">
                  {totalItems} {totalItems === 1 ? "item" : "items"} • ₹{subtotalInr}
                </p>
                <p className="text-xs text-emerald-100 truncate">
                  From {cart.restaurant.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => setDrawerOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold"
              >
                View Cart
              </button>
              <Link
                href="/checkout"
                className="px-4 py-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-extrabold"
              >
                Checkout →
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
