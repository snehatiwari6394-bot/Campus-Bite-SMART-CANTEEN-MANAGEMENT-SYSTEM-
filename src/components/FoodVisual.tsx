import React, { useState } from 'react';
import { Utensils } from 'lucide-react';
import { DietType } from '../types/canteen';

interface FoodVisualProps {
  name: string;
  imageUrl?: string;
  dietType: DietType;
  categoryName?: string;
  unavailable?: boolean;
  className?: string;
}

export const FoodVisual: React.FC<FoodVisualProps> = ({
  name,
  imageUrl,
  categoryName,
  unavailable = false,
  className = 'aspect-[4/3]',
}) => {
  const [imgError, setImgError] = useState(false);
  const hasPhoto = Boolean(imageUrl && imageUrl.trim().length > 0 && !imgError);

  const lower = name.toLowerCase();
  const accentBg =
    lower.includes('chai') || lower.includes('coffee') || lower.includes('lassi')
      ? 'from-amber-50 via-[#F8FAF5] to-stone-100'
      : 'from-emerald-50/70 via-[#F8FAF5] to-stone-100';

  return (
    <div className={`relative w-full overflow-hidden bg-stone-100 ${className}`}>
      {hasPhoto ? (
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`h-full w-full object-cover transition-transform duration-300 ${
            unavailable ? 'grayscale opacity-60' : 'group-hover:scale-[1.03]'
          }`}
        />
      ) : (
        <div
          className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${accentBg} p-4 text-center ${
            unavailable ? 'grayscale opacity-60' : ''
          }`}
        >
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-900/10 bg-white/90 text-[#14532D] shadow-xs">
            <Utensils className="h-5 w-5" />
          </div>
          <span className="max-w-[85%] truncate text-xs font-medium text-[#14532D]/80">
            {categoryName || 'Campus Kitchen Special'}
          </span>
        </div>
      )}

      {/* Veg dietary indicator mark */}
      <div
        title="Pure Veg"
        className={`absolute top-2.5 left-2.5 flex h-5 w-5 items-center justify-center rounded bg-white/95 shadow-xs ring-1 ring-black/10 ${
          unavailable ? 'grayscale opacity-70' : ''
        }`}
      >
        <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
      </div>

      {/* Zomato-style grey unavailable strip */}
      {unavailable && (
        <div className="absolute inset-x-0 bottom-0 bg-stone-800/80 px-3 py-1.5 text-center text-[11px] font-semibold tracking-wide text-stone-100">
          Currently Not Available
        </div>
      )}
    </div>
  );
};
