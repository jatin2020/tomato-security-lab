import Link from "next/link";
import { Clock, Star, Tag } from "lucide-react";
import type { RestaurantSummary } from "@/lib/types";
import { BrandLogo } from "./BrandLogo";

export function RestaurantCard({ restaurant }: { restaurant: RestaurantSummary }) {
  return (
    <Link
      href={`/restaurants/${restaurant.slug}`}
      className="group bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 shadow-sm hover:shadow-xl transition-all duration-200 overflow-hidden flex flex-col"
    >
      {/* Visual Brand Banner */}
      <div
        className="relative h-36 w-full flex items-center justify-between px-5 overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${restaurant.accent_color}ee 0%, ${restaurant.accent_color}99 55%, #1c1c1cdd 100%)`,
        }}
      >
        <div
          className="absolute -right-8 -top-8 w-36 h-36 rounded-full opacity-15 bg-white pointer-events-none"
        />
        <div className="relative z-10 flex items-center gap-3.5">
          <BrandLogo
            src={restaurant.logo_url}
            alt={restaurant.name}
            sizeClass="w-20 h-20 ring-4 ring-white/25 group-hover:scale-105 transition-transform duration-200"
          />
          <div className="text-white">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-sm">
              {restaurant.is_pure_veg ? "Pure Veg" : `${restaurant.item_count} Dishes`}
            </span>
            <p className="text-xs text-white/85 mt-1.5 font-medium line-clamp-1">
              {restaurant.locality}, {restaurant.city}
            </p>
          </div>
        </div>

        {restaurant.offer_text && (
          <div className="absolute bottom-2.5 left-3.5 z-10 inline-flex items-center gap-1 bg-blue-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow">
            <Tag className="w-3 h-3" />
            <span>{restaurant.offer_text}</span>
          </div>
        )}

        <div className="absolute bottom-2.5 right-3.5 z-10 bg-white/95 backdrop-blur-sm text-slate-800 text-[11px] font-bold px-2.5 py-1 rounded-md shadow flex items-center gap-1">
          <Clock className="w-3 h-3 text-tomato-500" />
          <span>{restaurant.delivery_time_mins} mins</span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold text-slate-900 text-base leading-snug group-hover:text-tomato-500 transition-colors line-clamp-1">
              {restaurant.name}
            </h3>
            <span className="inline-flex items-center gap-1 bg-emerald-700 text-white text-xs font-bold px-2 py-0.5 rounded-md shrink-0">
              <span>{restaurant.rating.toFixed(1)}</span>
              <Star className="w-3 h-3 fill-white" />
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 line-clamp-1">
            {restaurant.cuisine_tags.join(" • ")}
          </p>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <span>₹{restaurant.cost_for_two} for two</span>
          <span className="font-semibold text-tomato-500 group-hover:translate-x-0.5 transition-transform">
            View Menu →
          </span>
        </div>
      </div>
    </Link>
  );
}
