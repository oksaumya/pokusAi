"use client";

interface RideOption {
  platform: string;
  displayName: string;
  rideType: string;
  price: number;
  eta: number;
  surgeMultiplier: number;
}

interface FoodOption {
  platform: string;
  displayName: string;
  totalPrice: number;
  deliveryEta: number;
  deliveryFee: number;
}

interface RideProps {
  type: "ride";
  options: RideOption[];
  recommended: string;
  selected: string;
  onSelect: (p: string) => void;
}
interface FoodProps {
  type: "food";
  options: FoodOption[];
  recommended: string;
  selected: string;
  onSelect: (p: string) => void;
}
type Props = RideProps | FoodProps;

const PLATFORM_BG: Record<string, string> = {
  uber: "bg-black text-white",
  ola: "bg-emerald-600 text-white",
  rapido: "bg-amber-400 text-black",
  swiggy: "bg-orange-500 text-white",
  zomato: "bg-red-500 text-white",
};

export default function PlatformComparison(props: Props) {
  const { options, recommended, selected, onSelect } = props;

  if (props.type === "ride") {
    const rideOptions = options as RideOption[];
    const cheapest = rideOptions.reduce((a, b) => a.price < b.price ? a : b).platform;

    return (
      <div className="grid grid-cols-3 gap-2">
        {rideOptions.map((opt) => {
          const isSelected = opt.platform === selected;
          const isRec = opt.platform === recommended;
          const isCheapest = opt.platform === cheapest && !isRec;

          return (
            <button
              key={opt.platform}
              onClick={() => onSelect(opt.platform)}
              className={`relative flex flex-col items-center py-3.5 px-2 rounded-xl border-2 transition-all text-center ${
                isSelected
                  ? "border-indigo-500 bg-indigo-50 shadow-sm"
                  : "border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50"
              }`}
            >
              {isRec && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] bg-indigo-600 text-white px-2 py-0.5 rounded-full font-semibold whitespace-nowrap shadow-sm">
                  Best
                </span>
              )}
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded mb-2 ${PLATFORM_BG[opt.platform] ?? "bg-slate-200 text-slate-700"}`}>
                {opt.displayName}
              </span>
              <span className="text-sm font-bold text-slate-900">₹{opt.price}</span>
              <span className="text-xs text-slate-400 mt-0.5">{opt.eta} min</span>
              {opt.surgeMultiplier > 1.15 && (
                <span className="text-[10px] text-amber-600 font-medium mt-0.5">
                  {opt.surgeMultiplier.toFixed(1)}× surge
                </span>
              )}
              {isCheapest && (
                <span className="text-[10px] text-emerald-600 font-medium mt-0.5">Cheapest</span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const foodOptions = options as FoodOption[];
  const fastest = foodOptions.reduce((a, b) => a.deliveryEta < b.deliveryEta ? a : b).platform;
  const cheapest = foodOptions.reduce((a, b) => a.totalPrice < b.totalPrice ? a : b).platform;

  return (
    <div className="grid grid-cols-2 gap-2">
      {foodOptions.map((opt) => {
        const isSelected = opt.platform === selected;
        const isFastest = opt.platform === fastest;
        const isCheap = opt.platform === cheapest && !isFastest;

        return (
          <button
            key={opt.platform}
            onClick={() => onSelect(opt.platform)}
            className={`relative flex flex-col items-center py-3.5 px-3 rounded-xl border-2 transition-all text-center ${
              isSelected
                ? "border-orange-400 bg-orange-50 shadow-sm"
                : "border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50"
            }`}
          >
            {(isFastest || isCheap) && (
              <span className={`absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap shadow-sm ${
                isFastest ? "bg-orange-500 text-white" : "bg-emerald-500 text-white"
              }`}>
                {isFastest ? "Fastest" : "Cheapest"}
              </span>
            )}
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded mb-2 ${PLATFORM_BG[opt.platform] ?? "bg-slate-200 text-slate-700"}`}>
              {opt.displayName}
            </span>
            <span className="text-sm font-bold text-slate-900">₹{opt.totalPrice}</span>
            <span className="text-xs text-slate-400 mt-0.5">{opt.deliveryEta} min</span>
            <span className="text-[10px] text-slate-400 mt-0.5">
              {opt.deliveryFee === 0 ? "Free delivery" : `+₹${opt.deliveryFee} delivery`}
            </span>
          </button>
        );
      })}
    </div>
  );
}
