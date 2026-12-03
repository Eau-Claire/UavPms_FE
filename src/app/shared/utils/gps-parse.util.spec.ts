import { describe, expect, it } from 'vitest';
import { formatGpsPair, parseGpsCoordinates } from './gps-parse.util';

describe('parseGpsCoordinates', () => {
  it('parses JSON strings, objects, comma strings, and separate lat/lng fields', () => {
    expect(parseGpsCoordinates('{"lat":20.84491,"lng":106.68808}')).toEqual({ lat: 20.84491, lng: 106.68808 });
    expect(parseGpsCoordinates({ latitude: 10.76262, longitude: 106.66017 })).toEqual({ lat: 10.76262, lng: 106.66017 });
    expect(parseGpsCoordinates('20.80, 106.60')).toEqual({ lat: 20.8, lng: 106.6 });
    expect(parseGpsCoordinates('', '21.0285', '105.8542')).toEqual({ lat: 21.0285, lng: 105.8542 });
    expect(formatGpsPair({ lat: 20.8, lng: 106.6 })).toBe('20.8, 106.6');
  });

  it('returns null for missing, (0,0), malformed, or out-of-range coordinates', () => {
    expect(parseGpsCoordinates(null)).toBeNull();
    expect(parseGpsCoordinates('{"lat":0,"lng":0}')).toBeNull();
    expect(parseGpsCoordinates('invalid')).toBeNull();
    expect(parseGpsCoordinates('99.5, 106.6')).toBeNull();
    expect(formatGpsPair(null)).toBe('');
  });
});
