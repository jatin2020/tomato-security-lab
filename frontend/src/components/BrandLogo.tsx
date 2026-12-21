import React from "react";

interface BrandLogoProps {
  src: string;
  alt: string;
  sizeClass?: string;
  className?: string;
}

export function BrandLogo({
  src,
  alt,
  sizeClass = "w-14 h-14",
  className = "",
}: BrandLogoProps) {
  const isSvg = src.toLowerCase().endsWith(".svg");
  return (
    <div
      className={`relative rounded-full overflow-hidden bg-white border border-slate-200/80 shadow-sm shrink-0 ${sizeClass} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className={`w-full h-full object-cover ${isSvg ? "scale-100" : "scale-[1.09]"}`}
      />
    </div>
  );
}
