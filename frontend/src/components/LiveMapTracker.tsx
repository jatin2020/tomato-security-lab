"use client";

import React from "react";
import { Bike, Home, Store } from "lucide-react";

interface LiveMapTrackerProps {
  restaurantName: string;
  restaurantLocality: string;
  deliveryAddress: string;
  progressPercent: number;
  status: string;
  riderName: string;
}

export function LiveMapTracker({
  restaurantName,
  restaurantLocality,
  deliveryAddress,
  progressPercent,
  status,
  riderName,
}: LiveMapTrackerProps) {
  const clamped = Math.max(0, Math.min(100, progressPercent));
  // Bezier-like smooth position from (70, 175) -> control (280, 30) -> (530, 110)
  const t = clamped / 100;
  const p0 = { x: 75, y: 170 };
  const p1 = { x: 285, y: 35 };
  const p2 = { x: 525, y: 115 };
  const riderX = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x;
  const riderY = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y;

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
      <svg
        viewBox="0 0 600 230"
        className="w-full h-56 sm:h-64 block"
        role="img"
        aria-label="Live delivery route map"
      >
        <defs>
          <linearGradient id="mapBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#EEF2F6" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
        </defs>
        <rect width="600" height="230" fill="url(#mapBg)" />

        {/* Stylized city blocks and avenues */}
        <g stroke="#FFFFFF" strokeWidth="6" opacity="0.85">
          <line x1="0" y1="55" x2="600" y2="75" />
          <line x1="0" y1="140" x2="600" y2="120" />
          <line x1="0" y1="198" x2="600" y2="190" />
          <line x1="120" y1="0" x2="95" y2="230" />
          <line x1="270" y1="0" x2="295" y2="230" />
          <line x1="435" y1="0" x2="420" y2="230" />
        </g>

        {/* Park patches */}
        <rect x="145" y="85" width="75" height="38" rx="8" fill="#D1FAE5" opacity="0.85" />
        <rect x="340" y="140" width="68" height="35" rx="8" fill="#D1FAE5" opacity="0.85" />

        {/* Planned Route */}
        <path
          d={`M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`}
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="6"
          strokeDasharray="8 8"
          strokeLinecap="round"
        />

        {/* Completed Path highlight */}
        <path
          d={`M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`}
          fill="none"
          stroke="#E23744"
          strokeWidth="5"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${clamped} 100`}
        />

        {/* Restaurant Origin Pin */}
        <g transform={`translate(${p0.x}, ${p0.y})`}>
          <circle r="18" fill="#FFFFFF" stroke="#1E293B" strokeWidth="3" />
          <circle r="6" fill="#E23744" />
        </g>

        {/* Destination Pin */}
        <g transform={`translate(${p2.x}, ${p2.y})`}>
          <circle
            r="22"
            fill={status === "DELIVERED" ? "#10B981" : "#1E293B"}
            opacity="0.16"
          />
          <circle
            r="16"
            fill={status === "DELIVERED" ? "#10B981" : "#0F172A"}
            stroke="#FFFFFF"
            strokeWidth="3"
          />
        </g>

        {/* Animated Delivery Partner Pin */}
        {status !== "DELIVERED" && (
          <g transform={`translate(${riderX}, ${riderY})`}>
            <circle r="20" fill="#E23744" opacity="0.2">
              <animate
                attributeName="r"
                values="15;25;15"
                dur="1.8s"
                repeatCount="indefinite"
              />
            </circle>
            <circle r="14" fill="#E23744" stroke="#FFFFFF" strokeWidth="3" />
            <circle r="4" fill="#FFFFFF" />
          </g>
        )}
      </svg>

      {/* Map Corner Labels */}
      <div className="p-3.5 bg-white border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400">Pickup</p>
            <p className="font-semibold text-slate-900 truncate">
              {restaurantName} ({restaurantLocality})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-tomato-50 text-tomato-600 flex items-center justify-center shrink-0">
            <Bike className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400">Delivery Partner</p>
            <p className="font-semibold text-slate-900 truncate">
              {status === "DELIVERED" ? `${riderName} • Delivered` : `${riderName} • En route`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Home className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400">Drop Location</p>
            <p className="font-semibold text-slate-900 truncate">{deliveryAddress}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
