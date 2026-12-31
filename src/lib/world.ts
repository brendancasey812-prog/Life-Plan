import { geoCentroid } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { Topology } from "topojson-specification";
import topology from "world-atlas/countries-110m.json";

/**
 * The world, once. At 110m a country is a few hundred points — enough to be
 * recognisably itself at the size a globe is drawn, and small enough (about
 * 100 KB) to ship inside a static site with no map server behind it.
 */
export interface Country {
  /** The UN numeric code the atlas keys countries by. */
  id: string;
  name: string;
  feature: Feature<Geometry>;
  /** Where a pin for the country goes, in degrees. */
  centre: [number, number];
}

const collection = feature(
  topology as unknown as Topology,
  (topology as unknown as Topology).objects.countries,
) as FeatureCollection<Geometry>;

export const COUNTRIES: Country[] = collection.features
  .map((f) => ({
    id: String(f.id),
    name: String((f.properties as { name?: string })?.name ?? "Somewhere"),
    feature: f,
    centre: geoCentroid(f) as [number, number],
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]));

export function countryById(id: string | null | undefined): Country | undefined {
  return id ? BY_ID.get(id) : undefined;
}

/** Every country's outline, for drawing the globe in one pass. */
export const LAND = collection;
