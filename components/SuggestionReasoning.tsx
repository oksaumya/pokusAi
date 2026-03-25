"use client";

interface Props {
  text: string;
  type: "ride" | "food";
}

export default function SuggestionReasoning({ text, type }: Props) {
  const styles =
    type === "ride"
      ? "border-blue-400 bg-blue-50 text-blue-800"
      : "border-orange-400 bg-orange-50 text-orange-800";

  return (
    <div className={`flex gap-3 px-4 py-3 rounded-xl border-l-[3px] ${styles}`}>
      <span className="text-base flex-shrink-0 mt-0.5">
        {type === "ride" ? "📍" : "💡"}
      </span>
      <p className="text-sm leading-relaxed">{text}</p>
    </div>
  );
}
