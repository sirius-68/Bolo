/* Ratings, per service. A worker's one number ("4.8 ★") is earned on different kinds of jobs; this says which:
   the combined rating is labelled with what it covers ("for all 3 services"), and each service has its own line. */
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { db } from '../data/db';
import { R } from '../logic/server';
import { GIcon } from './icons';
import { ServiceRating, loadServiceRatings, serviceRatings } from './services';
import { useG } from './theme';
import { T } from './ui';
import { tr } from '../logic/lang';

/** A worker's ratings per service, loaded once per profile ('me' for my own). */
export function useServiceRatings(id: string): ServiceRating[] {
  const uid = id === 'me' ? db.uid || '' : R(id) || '';
  const [rows, setRows] = useState<ServiceRating[]>(() => (uid ? serviceRatings(uid) : []));
  useEffect(() => {
    let live = true;
    if (uid) void loadServiceRatings(uid).then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [uid]);
  return rows;
}

/** What the combined rating covers, in a few words: "for all 3 services", "all for House wiring", "from 4 ratings". */
export function scopeOf(rows: ServiceRating[], total: number): string {
  const rated = rows.filter((r) => r.reviews > 0);
  const named = rated.filter((r) => r.service);
  const n = rated.reduce((a, r) => a + r.reviews, 0) || total;
  if (!n) return '';
  if (named.length >= 2) return tr('for all {length} services', { length: named.length });
  if (named.length === 1 && rated.length === 1) return tr('all for {service}', { service: named[0].service });
  if (named.length === 1) return tr('{service} and other jobs', { service: named[0].service });
  return n === 1 ? tr('from 1 rating') : tr('from {n} ratings', { n });
}
/** The rating to show for one service: their rating for it when they have one, else their combined rating, said as such. */
export function ratingFor(rows: ServiceRating[], service: string | undefined | null, overall: number, total: number): { stars: number; n: number; own: boolean } {
  const hit = service ? rows.find((r) => r.service.toLowerCase() === service.toLowerCase() && r.reviews > 0) : undefined;
  return hit && hit.rating ? { stars: hit.rating, n: hit.reviews, own: true } : { stars: overall, n: total, own: false };
}

/** On my own profile: one line per service, stars and how many ratings, or "Not rated yet" for a service they list but were never rated for. */
export function RatingsByService({ rows, listed, focus }: { rows: ServiceRating[]; listed: string[]; focus?: string | null }) {
  const t = useG();
  const low = (s: string) => s.toLowerCase();
  const rated = rows.filter((r) => r.reviews > 0 || r.jobs > 0);
  const lines: { name: string; r?: ServiceRating; listed: boolean }[] = [
    ...rated.filter((r) => r.service).map((r) => ({ name: r.service, r, listed: listed.some((x) => low(x) === low(r.service)) })),
    ...listed.filter((x) => !rated.some((r) => low(r.service) === low(x))).map((name) => ({ name, listed: true })),
    ...rated.filter((r) => !r.service).map((r) => ({ name: tr('Other jobs'), r, listed: true })),
  ];
  // the service this person is looking for comes first
  if (focus) lines.sort((a, b) => +(low(b.name) === low(focus)) - +(low(a.name) === low(focus)));
  if (!lines.length) return null;
  return (
    <View>
      {lines.map((x, i) => (
        <View key={x.name + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderBottomWidth: i === lines.length - 1 ? 0 : 1, borderBottomColor: t.line }}>
          <View style={{ flex: 1 }}>
            <T s={15} w={focus && low(x.name) === low(focus) ? 8 : 6}>
              {tr(x.name)}
            </T>
            {!x.listed ? (
              <T s={12} c="muted">{tr('No longer offered')}</T>
            ) : null}
          </View>
          {x.r && x.r.reviews > 0 && x.r.rating ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T s={15} w={8}>
                {x.r.rating.toFixed(1)}
              </T>
              <GIcon name="star" size={14} />
              <T s={13} c="muted">
                {` · ${tr('{n} {ratings}', { n: x.r.reviews, ratings: x.r.reviews === 1 ? 'rating' : 'ratings' })}`}
              </T>
            </View>
          ) : (
            <T s={13} c="muted">
              {x.r && x.r.jobs > 0 ? tr('{jobs} {jobs2} · not rated yet', { jobs: x.r.jobs, jobs2: x.r.jobs === 1 ? 'job' : 'jobs' }) : tr('Not rated yet')}
            </T>
          )}
        </View>
      ))}
    </View>
  );
}

export type ServiceLine = { name: string; price: string; r?: ServiceRating; /** rated for it once, not offered any more */ gone?: boolean };
/** What a client sees on a profile: every service once, with its rating and its price. The one they are looking for comes
    first, then the rated ones. A service they were rated for but don't offer any more stays, and says so. */
export function serviceLines(rows: ServiceRating[], prices: [string, string][], focus?: string | null): ServiceLine[] {
  const low = (s: string) => s.toLowerCase();
  const rated = rows.filter((r) => r.reviews > 0 && r.rating);
  const lines: ServiceLine[] = [
    ...prices.map(([name, price]) => ({ name, price, r: rated.find((r) => low(r.service) === low(name)) })),
    ...rated.filter((r) => !prices.some(([n]) => low(n) === low(r.service))).map((r) => ({ name: r.service || tr('Other jobs'), price: '', r, gone: !!r.service && prices.length > 0 })),
  ];
  const at = (x: ServiceLine) => (focus && low(x.name) === low(focus) ? 2 : x.r ? 1 : 0);
  return lines.map((x, i) => ({ x, i })).sort((a, b) => at(b.x) - at(a.x) || a.i - b.i).map(({ x }) => x);
}
export function ServicesAndRatings({ lines }: { lines: ServiceLine[] }) {
  const t = useG();
  return (
    <View>
      {lines.map((x, i) => (
        <View key={x.name + i} testID={`service-${i}`} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.line }}>
          {/* a long name keeps its line; the rating then goes under it */}
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2 }}>
            <T s={15}>{tr(x.name)}</T>
            {x.r?.rating ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <T s={15} w={8}>
                  {x.r.rating.toFixed(1)}
                </T>
                <GIcon name="star" size={14} />
                <T s={13} c="muted">
                  {`· ${tr('{n} {ratings}', { n: x.r.reviews, ratings: x.r.reviews === 1 ? 'rating' : 'ratings' })}`}
                </T>
              </View>
            ) : (
              <T s={13} c="muted">{tr('Not rated yet')}</T>
            )}
          </View>
          {x.gone ? <T s={13} c="muted">{tr('No longer offered')}</T> : x.price ? <T s={15} w={8}>{x.price}</T> : null}
        </View>
      ))}
    </View>
  );
}

/** A worker's rating in words that say what it is for: "4.9 ★ for house wiring (3)", "4.6 ★ for all 3 services",
    "4.6 ★ from 5 ratings", or "New on getit". For lists of offers, where a bare "4.6 ★" would read as being for this job. */
export function ratingText(rows: ServiceRating[], service: string | undefined | null, overall: number, total: number): string {
  const r = ratingFor(rows, service, overall, total);
  if (!r.stars) return tr('New on getit');
  if (r.own && service) return tr('{stars} ★ for {service} ({n})', { stars: r.stars.toFixed(1), service: service.toLowerCase(), n: r.n });
  const scope = scopeOf(rows, total);
  return `${r.stars.toFixed(1)} ★ ${scope || tr('overall')}${service && rows.some((x) => x.service && x.reviews > 0) ? tr(', none for {service}', { service: service.toLowerCase() }) : ''}`;
}
/** The same, as a hook for one person (loads their ratings per service once). */
export function useRatingText(id: string, service: string | undefined | null, overall: number, total: number): string {
  return ratingText(useServiceRatings(id), service, overall, total);
}
/** The same, as a line of text (for rows in a list, where a hook can't be called per row). */
export function RatingText({ id, service, overall, total, tail }: { id: string; service?: string | null; overall: number; total: number; tail?: string }) {
  const text = useRatingText(id, service, overall, total);
  return (
    <T s={13} c="muted" lines={2}>
      {[text, tail].filter(Boolean).join(' · ')}
    </T>
  );
}
