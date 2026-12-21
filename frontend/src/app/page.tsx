"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Flame,
  Leaf,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Utensils,
} from "lucide-react";
import { api } from "@/lib/api";
import type { RecommendationItem, RestaurantSummary } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useLocation } from "@/context/LocationContext";
import { BrandLogo } from "@/components/BrandLogo";
import { RestaurantCard } from "@/components/RestaurantCard";

const CUISINE_CHIPS = [
  { label: "All", value: "" },
  { label: "Biryani", value: "Biryani" },
  { label: "Pizza", value: "Pizza" },
  { label: "Burgers", value: "Burgers" },
  { label: "North Indian", value: "North Indian" },
  { label: "Khichdi", value: "Khichdi" },
  { label: "Bowls", value: "Bowls" },
  { label: "Mediterranean", value: "Mediterranean" },
  { label: "Mexican", value: "Mexican" },
  { label: "Desserts", value: "Desserts" },
  { label: "Snacks", value: "Snacks" },
];

function HomePageContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const { user } = useAuth();
  const { city, locality, source, detecting, detectCurrentLocation } = useLocation();

  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [allBrands, setAllBrands] = useState<RestaurantSummary[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [recPreference, setRecPreference] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState(initialQuery);
  const [selectedCuisine, setSelectedCuisine] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [rating42, setRating42] = useState(false);
  const [sortBy, setSortBy] = useState("featured");

  useEffect(() => {
    setSearchInput(initialQuery);
  }, [initialQuery]);

  // Fetch unfiltered brand roster once (and whenever city changes) for "Top brands for you" strip
  useEffect(() => {
    api
      .getRestaurants({ sort: "featured", city, locality })
      .then((list) => setAllBrands(list))
      .catch(() => {});
  }, [city, locality]);

  useEffect(() => {
    if (!user) {
      setRecommendations([]);
      setRecPreference("");
      return;
    }
    api
      .getRecommendations()
      .then((data) => {
        setRecommendations(data.items);
        setRecPreference(data.preference);
      })
      .catch(() => {
        setRecommendations([]);
      });
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getRestaurants({
        q: searchInput.trim() || undefined,
        cuisine: selectedCuisine || undefined,
        veg_only: vegOnly || undefined,
        min_rating: rating42 ? 4.3 : undefined,
        sort: sortBy,
        city,
        locality,
      })
      .then((data) => {
        if (active) setRestaurants(data);
      })
      .catch((err) => {
        if (active) setError(err?.message || "Unable to load restaurants");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchInput, selectedCuisine, vegOnly, rating42, sortBy, city, locality]);

  return (
    <div className="pb-12">
      {/* Hero Banner */}
      <section className="relative bg-gradient-to-br from-slate-950 via-slate-900 to-tomato-700 text-white overflow-hidden">
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,#E23744,transparent_55%)]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 relative z-10">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/15 text-tomato-100 backdrop-blur-sm">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Hot Meals • Express Delivery • Live Tracking
              </span>
              <button
                type="button"
                onClick={() => void detectCurrentLocation()}
                disabled={detecting}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-colors"
              >
                {detecting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                ) : source === "auto" ? (
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>
                  {detecting
                    ? "Detecting city..."
                    : locality
                    ? `${locality}, ${city}`
                    : `City: ${city}`}
                </span>
              </button>
            </div>
            <h1 className="mt-4 text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Craving something great?{" "}
              <span className="text-tomato-400">Tomato</span> delivers it hot.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
              Explore top-rated restaurants and neighborhood kitchens in {city}. Fresh meals,
              seamless checkout, and real-time delivery updates.
            </p>

            {/* Hero Search */}
            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <div className="flex-1 flex items-center bg-white rounded-xl px-4 py-3 shadow-lg">
                <Search className="w-5 h-5 text-slate-400 mr-3 shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search biryani, pizza, khichdi, Domino's, Homely..."
                  className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {searchInput && (
                  <button
                    onClick={() => setSearchInput("")}
                    className="text-xs font-semibold text-slate-400 hover:text-slate-600 ml-2"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-white">
                <Timer className="w-4 h-4 text-emerald-400" />
                <span>Promo: <code className="font-bold text-amber-300">TOMATO50</code> (₹50 OFF)</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Top Brands Carousel */}
        {allBrands.length > 0 && (
          <section className="mt-10">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                Top brands for you
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                {allBrands.length} restaurants
              </span>
            </div>
            <div className="flex gap-5 overflow-x-auto no-scrollbar pb-2">
              {allBrands.map((brand) => (
                <Link
                  key={brand.id}
                  href={`/restaurants/${brand.slug}`}
                  className="group flex flex-col items-center shrink-0 w-24 text-center"
                >
                  <BrandLogo
                    src={brand.logo_url}
                    alt={brand.name}
                    sizeClass="w-20 h-20 ring-2 ring-transparent group-hover:ring-tomato-500 transition-all shadow-md"
                  />
                  <span className="mt-2 text-xs font-bold text-slate-800 group-hover:text-tomato-500 line-clamp-2 leading-tight">
                    {brand.name}
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5">
                    {brand.delivery_time_mins} mins
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Personalized Taste Picks */}
        {user && recommendations.length > 0 && (
          <section className="mt-10">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  Picked for your taste
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Based on your preference for{" "}
                  <span className="font-bold text-slate-700">{recPreference}</span>
                </p>
              </div>
              <Link
                href="/profile"
                className="text-xs font-bold text-tomato-600 hover:underline"
              >
                Edit preference
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {recommendations.map((rec, idx) => (
                <Link
                  key={`${rec.restaurant_id}-${rec.dish_title}-${idx}`}
                  href={`/restaurants/${rec.restaurant_slug}`}
                  className="bg-white rounded-2xl border border-slate-200/80 hover:border-tomato-300 p-4 flex items-center justify-between gap-3 shadow-xs transition-all"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-tomato-600 truncate">
                      {rec.restaurant_name}
                    </p>
                    <p className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                      {rec.dish_title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{rec.category}</p>
                  </div>
                  <span className="text-sm font-extrabold text-slate-900 shrink-0">
                    ₹{rec.price_inr}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Cuisine Quick Filters + Controls */}
        <section className="mt-10">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
            {CUISINE_CHIPS.map((chip) => {
              const active = selectedCuisine === chip.value;
              return (
                <button
                  key={chip.label}
                  onClick={() => setSelectedCuisine(chip.value)}
                  className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-all ${
                    active
                      ? "bg-tomato-500 text-white border-tomato-500 shadow-sm"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 py-3 border-y border-slate-200/80">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 mr-1">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filters:
              </span>
              <button
                onClick={() => setVegOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  vegOnly
                    ? "bg-emerald-50 text-emerald-700 border-emerald-500"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Leaf className="w-3.5 h-3.5" />
                Pure Veg
              </button>
              <button
                onClick={() => setRating42((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  rating42
                    ? "bg-amber-50 text-amber-700 border-amber-500"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                Rating 4.3+
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="sortSelect" className="font-semibold text-slate-500">
                Sort by:
              </label>
              <select
                id="sortSelect"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-800 focus:outline-none focus:border-tomato-500"
              >
                <option value="featured">Recommended</option>
                <option value="rating">Rating: High to Low</option>
                <option value="delivery_time">Delivery Time</option>
                <option value="cost_low">Cost: Low to High</option>
              </select>
            </div>
          </div>
        </section>

        {/* Restaurant Grid */}
        <section className="mt-8">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <Utensils className="w-5 h-5 text-tomato-500" />
              <span>
                {searchInput
                  ? `Search results for "${searchInput}" in ${city}`
                  : selectedCuisine
                  ? `${selectedCuisine} Restaurants in ${city}`
                  : `Best Food Delivery Restaurants in ${city}`}
              </span>
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {restaurants.length} {restaurants.length === 1 ? "place" : "places"}
            </span>
          </div>

          {error && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-5 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-slate-200 h-64 animate-pulse"
                />
              ))}
            </div>
          ) : restaurants.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <p className="text-lg font-bold text-slate-900">No matching restaurants found</p>
              <p className="text-sm text-slate-500 mt-1">
                Try clearing your filters or searching for another dish or brand.
              </p>
              <button
                onClick={() => {
                  setSearchInput("");
                  setSelectedCuisine("");
                  setVegOnly(false);
                  setRating42(false);
                }}
                className="mt-4 px-5 py-2 rounded-xl bg-tomato-500 text-white text-sm font-semibold"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {restaurants.map((rest) => (
                <RestaurantCard key={rest.id} restaurant={rest} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="h-56 bg-slate-200 rounded-2xl animate-pulse" />
        </div>
      }
    >
      <HomePageContent />
    </Suspense>
  );
}
