"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ClipboardList,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  Search,
  ShoppingBag,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { POPULAR_CITIES, useLocation } from "@/context/LocationContext";
import { NotificationBell } from "./NotificationBell";

export function Navbar() {
  const { user, logout } = useAuth();
  const {
    city,
    locality,
    source,
    detecting,
    error: locationError,
    detectCurrentLocation,
    setManualCity,
  } = useLocation();
  const { totalItems, subtotalInr, setDrawerOpen } = useCart();
  const router = useRouter();
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [customCity, setCustomCity] = useState("");
  const locationMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!locationMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        locationMenuRef.current &&
        !locationMenuRef.current.contains(event.target as Node)
      ) {
        setLocationMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLocationMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [locationMenuOpen]);

  const handleCustomCitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCity.trim()) return;
    await setManualCity(customCity.trim());
    setCustomCity("");
    setLocationMenuOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand Wordmark */}
        <div className="flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0 group">
            <span className="w-9 h-9 rounded-xl bg-tomato-500 text-white font-black italic text-xl flex items-center justify-center shadow-sm group-hover:bg-tomato-600 transition-colors">
              t
            </span>
            <span className="text-2xl font-black italic tracking-tight text-slate-900">
              tomato
            </span>
          </Link>

          <div className="relative" ref={locationMenuRef}>
            <button
              type="button"
              onClick={() => setLocationMenuOpen((v) => !v)}
              title={locality ? `${locality}, ${city}` : city}
              className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-100/90 hover:bg-slate-200/80 px-3 py-1.5 rounded-full transition-colors border border-slate-200/70"
            >
              {detecting ? (
                <Loader2 className="w-3.5 h-3.5 text-tomato-500 animate-spin shrink-0" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-tomato-500 shrink-0" />
              )}
              <span className="font-semibold text-slate-800 max-w-[120px] sm:max-w-[160px] truncate">
                {detecting ? "Detecting..." : city}
              </span>
              {locality && !detecting && (
                <span className="hidden xl:inline text-[11px] text-slate-500 max-w-[100px] truncate">
                  • {locality}
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {locationMenuOpen && (
              <div className="absolute left-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-4 z-50">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Current Delivery City
                    </p>
                    <p className="text-sm font-extrabold text-slate-900">
                      {locality ? `${locality}, ${city}` : city}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      source === "auto"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {source === "auto"
                      ? "GPS Live"
                      : source === "manual"
                      ? "Manual"
                      : source === "profile"
                      ? "Profile"
                      : "Default"}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={detecting}
                  onClick={async () => {
                    const detected = await detectCurrentLocation();
                    if (detected) {
                      setLocationMenuOpen(false);
                    }
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-tomato-50 hover:bg-tomato-100 text-tomato-600 text-xs font-bold transition-colors border border-tomato-200/80 disabled:opacity-60"
                >
                  {detecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LocateFixed className="w-4 h-4" />
                  )}
                  {detecting ? "Fetching current city..." : "Detect my current location"}
                </button>

                {locationError && (
                  <p className="mt-2.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5 leading-snug">
                    {locationError}
                  </p>
                )}

                <div className="mt-3 pt-3 border-t border-slate-100">
                  <p className="text-[11px] font-bold text-slate-500 mb-2">
                    Popular Cities
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_CITIES.map((preset) => {
                      const active = preset.toLowerCase() === city.toLowerCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={async () => {
                            await setManualCity(preset);
                            setLocationMenuOpen(false);
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                            active
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <form onSubmit={handleCustomCitySubmit} className="mt-3 flex gap-1.5">
                  <input
                    type="text"
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    placeholder="Or enter any city..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-tomato-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                  >
                    Set
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Search Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden md:flex flex-1 max-w-md items-center bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 focus-within:border-tomato-500 focus-within:bg-white transition-all"
        >
          <Search className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for restaurant, cuisine or a dish..."
            className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                if (pathname === "/") router.push("/");
              }}
              className="text-xs text-slate-400 hover:text-slate-600 ml-2"
            >
              Clear
            </button>
          )}
        </form>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <NotificationBell />

          {user && (
            <Link
              href="/orders"
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                pathname.startsWith("/orders")
                  ? "bg-tomato-50 text-tomato-600"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Orders</span>
            </Link>
          )}

          {/* Cart Button */}
          <button
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
          >
            <ShoppingBag className="w-4 h-4 text-tomato-400" />
            <span className="hidden sm:inline">Cart</span>
            {totalItems > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-tomato-500 text-white text-xs font-bold">
                {totalItems} • ₹{subtotalInr}
              </span>
            )}
          </button>

          {/* Auth Controls */}
          {user ? (
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                <span className="w-7 h-7 rounded-full bg-tomato-100 text-tomato-600 font-bold text-xs flex items-center justify-center">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline text-sm font-semibold text-slate-800 max-w-[110px] truncate">
                  {user.full_name.split(" ")[0]}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>

              {userMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-50"
                  onMouseLeave={() => setUserMenuOpen(false)}
                >
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-sm font-bold text-slate-900 truncate">{user.full_name}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                  <Link
                    href="/orders"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <ClipboardList className="w-4 h-4 text-slate-400" />
                    My Orders
                  </Link>
                  <Link
                    href="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <UserIcon className="w-4 h-4 text-slate-400" />
                    Profile & Address
                  </Link>
                  <button
                    onClick={() => {
                      logout();
                      setUserMenuOpen(false);
                      router.push("/");
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="px-3.5 py-2 rounded-xl text-sm font-semibold bg-tomato-500 hover:bg-tomato-600 text-white transition-colors"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
