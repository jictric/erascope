// Bekannte Orte aus Wikidata (npm run places): Ein Punkt auf der Karte heißt dann „Jerusalem“ oder „Bei Rom“
// statt nur „Ort in Israel“. Die Liste kommt nach dem Atlas, sie wird erst für „Wer herrschte hier?“ gebraucht.
import { fetchJson } from './data';
import type { LonLat, Text } from './history';

/** Länge, Breite, Radius in km, Sitelinks, deutscher Name, englischer Name, falls er anders lautet. */
export type PlaceRow = [number, number, number, number, string, string?];

/**
 * Bewohnte Orte (Radius aus der Einwohnerzahl), Orte ohne Einwohner oder aufgelöste (Troja, die Akropolis,
 * Ost-Berlin) und Ausgrabungsstätten, die keine Siedlung sind (Kolosseum, Stonehenge).
 */
export interface Places {
  towns: readonly PlaceRow[];
  ruins: readonly PlaceRow[];
  sites: readonly PlaceRow[];
}

export interface PlaceName {
  name: Text;
  /** Liegt der Punkt nur in der Nähe, nicht im Ort selbst. */
  near: boolean;
}

/** Bis so weit jenseits des Radius heißt ein Punkt „bei …“, weiter weg bleibt nur das Land. */
export const NEAR_KM = 15;
/** Eine Stätte nennt einen Punkt nur aus der Nähe und nur, wenn er in keinem Ort liegt: In Rom ist es Rom. */
export const SITE_KM = 3;

const EARTH_KM = 6371;
const RAD = Math.PI / 180;

/** Entfernung auf der Kugel. */
export function distanceKm([lon1, lat1]: LonLat, [lon2, lat2]: LonLat): number {
  const a =
    Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(a));
}

/** Breitengrade, über die hinaus kein Ort mehr nah genug sein kann (größter Radius plus NEAR_KM, 1° ≈ 111 km). */
const MAX_LAT = 1;

const toName = (p: PlaceRow, near: boolean): PlaceName => ({
  name: { de: p[4], ...(p[5] ? { en: p[5] } : {}) },
  near,
});

/** Der bekannteste Ort, in dessen Radius ein Punkt liegt, und der, an dessen Rand er am nächsten liegt. */
function around(at: LonLat, rows: readonly PlaceRow[]) {
  let inside: PlaceRow | undefined;
  let nearest: PlaceRow | undefined;
  let edge = Infinity;
  for (const p of rows) {
    if (Math.abs(p[1] - at[1]) > MAX_LAT) continue;
    const beyond = distanceKm(at, [p[0], p[1]]) - p[2];
    if (beyond <= 0 && (!inside || p[3] > inside[3])) inside = p;
    if (beyond < edge) [nearest, edge] = [p, beyond];
  }
  return { inside, nearest, edge };
}

/**
 * Der Ort, zu dem ein Punkt gehört. Liegt er in mehreren, der bekannteste bewohnte: auf der Akropolis Athen, in
 * Manhattan New York City, in Ost-Berlin Berlin, bei den Pyramiden Kairo; Potsdam bleibt Potsdam, weil es nicht
 * in Berlin liegt. Dann Orte ohne Einwohner (Troja), dann eine Stätte ganz in der Nähe (Stonehenge), sonst der
 * Ort, an dessen Rand der Punkt am nächsten liegt.
 */
export function nameAt(at: LonLat, places: Places): PlaceName | undefined {
  const town = around(at, places.towns);
  if (town.inside) return toName(town.inside, false);
  const ruin = around(at, places.ruins);
  if (ruin.inside) return toName(ruin.inside, false);
  let site: PlaceRow | undefined;
  let km = SITE_KM;
  for (const p of places.sites) {
    if (Math.abs(p[1] - at[1]) > MAX_LAT) continue;
    const d = distanceKm(at, [p[0], p[1]]);
    if (d <= km) [site, km] = [p, d];
  }
  if (site) return toName(site, false);
  const near = town.edge <= ruin.edge ? town : ruin;
  return near.nearest && near.edge <= NEAR_KM ? toName(near.nearest, true) : undefined;
}

let loaded: Places | null = null;
let pending: Promise<Places> | null = null;

const isPlaces = (j: unknown): j is Places =>
  !!j && typeof j === 'object' && (['towns', 'ruins', 'sites'] as const).every((k) => Array.isArray((j as Places)[k]));

/** Die Orte, sobald sie da sind; ohne Datei oder Netz leere Listen. */
export function loadPlaces(): Promise<Places> {
  pending ??= fetchJson(`${import.meta.env.BASE_URL}data/places.json`)
    .catch(() => null)
    .then((j) => (loaded = isPlaces(j) ? j : { towns: [], ruins: [], sites: [] }));
  return pending;
}

/** Schon geladene Orte, sonst null. */
export const placesLoaded = () => loaded;
