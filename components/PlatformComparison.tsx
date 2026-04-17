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

const PLATFORM_COLORS: Record<string, { bg: string; text: string }> = {
  uber: { bg: "bg-white", text: "text-black" },
  ola: { bg: "bg-emerald-500", text: "text-white" },
  rapido: { bg: "bg-amber-400", text: "text-black" },
  swiggy: { bg: "bg-orange-500", text: "text-white" },
  zomato: { bg: "bg-red-500", text: "text-white" },
};

export default function PlatformComparison(props: Props) {
  const { options, recommended, selected, onSelect } = props;

  if (props.type === "ride") {
    const rideOptions = options as RideOption[];
    const cheapest = rideOptions.reduce((a, b) => (a.price < b.price ? a : b)).platform;

    return (
      <div className="grid grid-cols-3 gap-2">
        {rideOptions.map((opt) => {
          const isSelected = opt.platform === selected;
          const isRec = opt.platform === recommended;
          const isCheapest = opt.platform === cheapest && !isRec;
          const colors = PLATFORM_COLORS[opt.platform] ?? { bg: "bg-slate-600", text: "text-white" };

          return (
            <button
              key={opt.platform}
              onClick={() => onSelect(opt.platform)}
              className={`relative flex flex-col items-center py-3.5 px-2 rounded-xl border-2 transition-all text-center ${
                isSelected
                  ? "border-blue-500/50 bg-blue-500/10"
                  : "border-dark-border bg-dark-bg/50 hover:border-dark-border hover:bg-dark-hover"
              }`}
            >
              {isRec && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] bg-blue-600 text-white px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap shadow-sm">
                  Best
                </span>
              )}
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md mb-2 ${colors.bg} ${colors.text}`}>
                {opt.displayName}
              </span>
              <span className="text-sm font-bold text-text-primary">₹{opt.price}</span>
              <span className="text-xs text-text-muted mt-0.5">{opt.eta} min</span>
              {opt.surgeMultiplier > 1.15 && (
                <span className="text-[10px] text-amber-400 font-medium mt-0.5">
                  {opt.surgeMultiplier.toFixed(1)}x surge
                </span>
              )}
              {isCheapest && (
                <span className="text-[10px] text-emerald-400 font-medium mt-0.5">
                  Cheapest
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const foodOptions = options as FoodOption[];
  const fastest = foodOptions.reduce((a, b) => (a.deliveryEta < b.deliveryEta ? a : b)).platform;
  const cheapest = foodOptions.reduce((a, b) => (a.totalPrice < b.totalPrice ? a : b)).platform;

  return (
    <div className="grid grid-cols-2 gap-2">
      {foodOptions.map((opt) => {
        const isSelected = opt.platform === selected;
        const isFastest = opt.platform === fastest;
        const isCheap = opt.platform === cheapest && !isFastest;
        const colors = PLATFORM_COLORS[opt.platform] ?? { bg: "bg-slate-600", text: "text-white" };

        return (
          <button
            key={opt.platform}
            onClick={() => onSelect(opt.platform)}
            className={`relative flex flex-col items-center py-3.5 px-3 rounded-xl border-2 transition-all text-center ${
              isSelected
                ? "border-orange-500/50 bg-orange-500/10"
                : "border-dark-border bg-dark-bg/50 hover:border-dark-border hover:bg-dark-hover"
            }`}
          >
            {(isFastest || isCheap) && (
              <span
                className={`absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap shadow-sm ${
                  isFastest ? "bg-orange-500 text-white" : "bg-emerald-500 text-white"
                }`}
              >
                {isFastest ? "Fastest" : "Cheapest"}
              </span>
            )}
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md mb-2 ${colors.bg} ${colors.text}`}>
              {opt.displayName}
            </span>
            <span className="text-sm font-bold text-text-primary">₹{opt.totalPrice}</span>
            <span className="text-xs text-text-muted mt-0.5">{opt.deliveryEta} min</span>
            <span className="text-[10px] text-text-muted mt-0.5">
              {opt.deliveryFee === 0 ? "Free delivery" : `+₹${opt.deliveryFee} delivery`}
            </span>
          </button>
        );
      })}
    </div>
  );
}
