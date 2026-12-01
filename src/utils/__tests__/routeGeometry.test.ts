import { metresBetween, trimRouteTo, type LngLat } from '../routeGeometry';

// A short route heading north through Minna, ~110 m between points.
const ROUTE: LngLat[] = [
  [6.55, 9.6],
  [6.55, 9.601],
  [6.55, 9.602],
  [6.55, 9.603],
  [6.55, 9.604],
];

describe('metresBetween', () => {
  it('measures about 111 m per 0.001° of latitude', () => {
    expect(metresBetween({ lat: 9.6, lng: 6.55 }, { lat: 9.601, lng: 6.55 })).toBeCloseTo(111, 0);
  });

  it('is zero for the same point', () => {
    expect(metresBetween({ lat: 9.6, lng: 6.55 }, { lat: 9.6, lng: 6.55 })).toBe(0);
  });
});

describe('trimRouteTo', () => {
  it('returns the route untouched without a position', () => {
    expect(trimRouteTo(ROUTE, null)).toBe(ROUTE);
  });

  it('starts the line at the rider and drops the part already covered', () => {
    const rider = { lat: 9.6021, lng: 6.5501 };
    expect(trimRouteTo(ROUTE, rider)).toEqual([
      [6.5501, 9.6021],
      [6.55, 9.603],
      [6.55, 9.604],
    ]);
  });

  it('keeps the whole route when the rider is at the start', () => {
    const trimmed = trimRouteTo(ROUTE, { lat: 9.6, lng: 6.55 });
    expect(trimmed).toHaveLength(ROUTE.length);
    expect(trimmed[trimmed.length - 1]).toEqual([6.55, 9.604]);
  });

  it('still draws a final segment when the rider is at the end', () => {
    expect(trimRouteTo(ROUTE, { lat: 9.604, lng: 6.55 })).toEqual([
      [6.55, 9.604],
      [6.55, 9.604],
    ]);
  });
});
