"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, LocateFixed, User as UserIcon } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useLocation } from "@/context/LocationContext";

const CUISINE_SUGGESTIONS = [
  "Biryani",
  "Pizza",
  "North Indian",
  "Burgers",
  "Khichdi",
  "Bowls",
  "Desserts",
];

export default function ProfilePage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { detecting, detectCurrentLocation, setManualCity } = useLocation();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [preferredCuisine, setPreferredCuisine] = useState("Biryani");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bundleText, setBundleText] = useState("");
  const [bundleBusy, setBundleBusy] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setPhone(user.phone);
      setCity(user.city);
      setPreferredCuisine(user.preferred_cuisine || "Biryani");
      setAddress(user.default_address);
    }
  }, [user]);

  if (!authLoading && !user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to manage profile</h1>
        <Link
          href="/login?next=/profile"
          className="inline-block mt-5 px-5 py-2.5 rounded-xl bg-tomato-500 text-white text-sm font-bold"
        >
          Log in
        </Link>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await api.updateProfile({
        full_name: fullName,
        phone,
        city,
        preferred_cuisine: preferredCuisine,
        default_address: address,
      });
      await setManualCity(city);
      await refreshUser();
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-tomato-50 text-tomato-600 flex items-center justify-center">
              <UserIcon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">Your Profile</h1>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>
          {user && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-right">
              <p className="text-[10px] font-bold uppercase text-emerald-700">Tomato Wallet</p>
              <p className="text-base font-extrabold text-emerald-800">
                ₹{user.wallet_balance_inr}
              </p>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}
        {saved && (
          <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700 font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            Profile updated successfully!
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-tomato-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-tomato-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">City</label>
                <button
                  type="button"
                  disabled={detecting}
                  onClick={async () => {
                    const found = await detectCurrentLocation();
                    if (found) setCity(found.city);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-tomato-600 hover:underline disabled:opacity-60"
                >
                  {detecting ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3 h-3" />
                  )}
                  {detecting ? "Detecting..." : "Use current city"}
                </button>
              </div>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-tomato-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Preferred Cuisine (Personalizes Home Recommendations)
            </label>
            <input
              type="text"
              value={preferredCuisine}
              onChange={(e) => setPreferredCuisine(e.target.value)}
              placeholder="e.g., Biryani, Pizza, North Indian"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-tomato-500"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CUISINE_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPreferredCuisine(item)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    preferredCuisine.toLowerCase() === item.toLowerCase()
                      ? "bg-tomato-50 text-tomato-600 border-tomato-300"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Default Delivery Address
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-tomato-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-tomato-500 hover:bg-tomato-600 text-white text-sm font-bold inline-flex items-center gap-2"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Changes
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-200 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Backup &amp; Restore Delivery Preferences
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Export your city, address, and cuisine preferences or restore from a saved bundle.
            </p>
          </div>
          <textarea
            rows={2}
            value={bundleText}
            onChange={(e) => setBundleText(e.target.value)}
            placeholder="Paste exported preference bundle here..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-mono focus:outline-none focus:border-tomato-500"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={bundleBusy}
              onClick={async () => {
                setBundleBusy(true);
                setError(null);
                try {
                  const res = await api.exportPreferences();
                  setBundleText(res.bundle);
                } catch (err: unknown) {
                  setError(err instanceof Error ? err.message : "Export failed");
                } finally {
                  setBundleBusy(false);
                }
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
            >
              Export Bundle
            </button>
            <button
              type="button"
              disabled={bundleBusy || !bundleText.trim()}
              onClick={async () => {
                setBundleBusy(true);
                setError(null);
                setSaved(false);
                try {
                  await api.importPreferences(bundleText.trim());
                  await refreshUser();
                  setSaved(true);
                } catch (err: unknown) {
                  setError(err instanceof Error ? err.message : "Import failed");
                } finally {
                  setBundleBusy(false);
                }
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-xs font-bold text-white"
            >
              Restore Bundle
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
