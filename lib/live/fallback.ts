// Fallback chain metadata — used by UI to show data freshness badge

export type DataSource = "live" | "mock" | "cached" | "static";

export function getDataSourceLabel(source: DataSource): string {
  switch (source) {
    case "live":
      return "Live";
    case "cached":
      return "Live (cached)";
    case "mock":
      return "Estimated";
    case "static":
      return "Estimated";
  }
}

export function isEstimated(source: DataSource): boolean {
  return source === "mock" || source === "static";
}
