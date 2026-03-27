"use client";

interface Props {
  text: string;
  type: "ride" | "food";
}

export default function SuggestionReasoning({ text, type }: Props) {
  const styles =
    type === "ride"
      ? "border-blue-500/30 bg-blue-500/5 text-blue-300"
      : "border-orange-500/30 bg-orange-500/5 text-orange-300";

  const icon =
    type === "ride" ? (
      <svg className="w-4 h-4 flex-shrink-0 mt-0.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
      </svg>
    ) : (
      <svg className="w-4 h-4 flex-shrink-0 mt-0.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18" />
      </svg>
    );

  return (
    <div className={`flex gap-3 px-4 py-3 rounded-xl border-l-[3px] ${styles}`}>
      {icon}
      <p className="text-[13px] leading-relaxed">{text}</p>
    </div>
  );
}
