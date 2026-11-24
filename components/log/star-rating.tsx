"use client";

import { useState } from "react";
import { STAR_PATH } from "@/components/star-path";

// ─── Half-star Rating Component ───────────────────────────────────────────────
// Hỗ trợ 0.5 step: click/hover nửa trái star = X.5, nửa phải = X
// Dùng SVG clip-path để vẽ nửa sao
interface StarRatingProps {
  rating: number;
  onRatingChange: (r: number) => void;
}

export function StarRating({ rating, onRatingChange }: StarRatingProps) {
  const [hover, setHover] = useState(0);
  const display = hover || rating;

  // Phát hiện nửa trái hay nửa phải của ngôi sao
  const getVal = (star: number, e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientX - rect.left < rect.width / 2 ? star - 0.5 : star;
  };

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => {
        const isFull = display >= star;
        const isHalf = !isFull && display >= star - 0.5;

        return (
          <button
            key={star}
            type="button"
            className="relative h-7 w-7 cursor-pointer flex-shrink-0"
            onMouseMove={(e) => setHover(getVal(star, e))}
            onMouseLeave={() => setHover(0)}
            onClick={(e) => {
              const v = getVal(star, e);
              onRatingChange(v === rating ? 0 : v);
            }}
          >
            {/* Nền: sao rỗng */}
            <svg viewBox="0 0 24 24" className="absolute inset-0 h-7 w-7 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path strokeLinecap="round" strokeLinejoin="round" d={STAR_PATH} />
            </svg>

            {/* Overlay: sao đầy hoặc nửa sao */}
            {(isFull || isHalf) && (
              <svg
                viewBox="0 0 24 24"
                className="absolute inset-0 h-7 w-7 text-primary"
                fill="currentColor"
                style={isHalf ? { clipPath: "inset(0 50% 0 0)" } : undefined}
              >
                <path d={STAR_PATH} />
              </svg>
            )}
          </button>
        );
      })}

      {/* Hiển thị giá trị số */}
      <span className="ml-2 min-w-[32px] text-xs tabular-nums text-[#9ab]">
        {display > 0 ? `${display}/5` : ""}
      </span>
    </div>
  );
}
