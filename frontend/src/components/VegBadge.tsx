import React from "react";

export function VegBadge({ isVeg, size = "sm" }: { isVeg: boolean; size?: "sm" | "md" }) {
  const box = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";
  const dot = size === "md" ? "w-2 h-2" : "w-1.5 h-1.5";
  return (
    <span
      title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      className={`inline-flex items-center justify-center rounded-[3px] border-[1.5px] shrink-0 ${box} ${
        isVeg ? "border-emerald-600" : "border-red-600"
      }`}
    >
      <span
        className={`rounded-full ${dot} ${isVeg ? "bg-emerald-600" : "bg-red-600"}`}
      />
    </span>
  );
}
