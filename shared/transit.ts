/** The part of the SWU answer (api.swu.de) that is used here */
type Passage = {
  StopNumber: number;
  StopName?: string;
  DepartureData?: {
    RouteName: string;
    DepartureDirectionText: string;
    PlatformName?: string | null;
    /** Only set once a vehicle is on its way. Until then the times are from the timetable. */
    VehicleNumber?: number | null;
    DepartureTimeScheduled: string;
    DepartureTimeActual?: string | null;
  }[];
};

export type Departure = {
  line: string;
  to: string;
  platform: string;
  /** Expected departure, including delays if `live` is set */
  at: string;
  planned: string;
  live: boolean;
};
export type Stop = { number: number; name: string; departures: Departure[] };

export function toStop({ StopPassage: p }: { StopPassage: Passage }): Stop {
  return {
    number: p.StopNumber,
    name: p.StopName ?? `Haltestelle ${p.StopNumber}`,
    departures: (p.DepartureData ?? []).map((d) => ({
      line: d.RouteName,
      to: d.DepartureDirectionText,
      platform: d.PlatformName ?? "",
      at: d.DepartureTimeActual ?? d.DepartureTimeScheduled,
      planned: d.DepartureTimeScheduled,
      live: typeof d.VehicleNumber === "number",
    })),
  };
}
