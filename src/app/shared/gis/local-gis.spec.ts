import { describe, expect, it, vi } from 'vitest';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import {
  attachLocalPmtilesFallback,
  buildLocalBasemapStyle,
  buildLocalGisStyle,
  buildLocalSchematicStyle,
  createLocalGisMap,
  ensurePmtilesProtocolRegistered,
  filterValidCoordinates,
  fitLocalGisBounds,
  isLocalOnlyMapUrl,
  isValidCoordinate,
  isWithinEvnspcCoverage,
  localCoverageMaxBounds,
  LOCAL_GLYPHS_URL,
  LOCAL_PMTILES_URL,
  resolveLocalMapMode,
  setLocalGisLines,
  setLocalGisRouteLine,
  transformLocalMapRequest,
} from './local-gis';

const EXTERNAL_HTTP_PATTERN = /https?:\/\//i;
const FORBIDDEN_PROVIDER_PATTERN =
  /openstreetmap|cartocdn|arcgisonline|arcgis|googleapis|google\.com|mapbox|stadiamaps|demotiles|esrigis|protomaps\.com/i;

function assertZeroExternalUrls(style: StyleSpecification): void {
  const serialized = JSON.stringify(style);
  expect(serialized).not.toMatch(EXTERNAL_HTTP_PATTERN);
  expect(serialized).not.toMatch(FORBIDDEN_PROVIDER_PATTERN);
  expect(style.sprite).toBeUndefined();
}

describe('local-gis (FE-REQ-004a)', () => {
  it('FR-031 camera GIS có animation và hỗ trợ duration 0', () => {
    const map = { fitBounds: vi.fn(), easeTo: vi.fn(), jumpTo: vi.fn() };
    const target = map as unknown as MapLibreMap;
    // Gọi cùng API qua kiểu hiện tại để RED kiểm hành vi, không lỗi biên dịch.
    const fit = fitLocalGisBounds as (
      map: MapLibreMap, points: [number, number][], padding: number, maxZoom: number,
      animation: { duration: number; essential: boolean },
    ) => void;
    fit(target, [[-170, -65], [-169, -64]], 32, 15, { duration: 700, essential: true });
    fit(target, [[-170, -65]], 32, 15, { duration: 0, essential: true });
    fit(target, [], 32, 15, { duration: 700, essential: true });
    expect(map.fitBounds).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      duration: 700, essential: true,
    }));
    expect(map.easeTo).toHaveBeenCalledWith(expect.objectContaining({ duration: 0, essential: true }));
    expect(map.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 700, essential: true }));
    expect(map.jumpTo).not.toHaveBeenCalled();
  });

  it('registers pmtiles protocol idempotently without locking global flag via custom mocks', () => {
    const firstMock = vi.fn();
    expect(ensurePmtilesProtocolRegistered(firstMock)).toBe(true);
    expect(ensurePmtilesProtocolRegistered(firstMock)).toBe(false);
    expect(firstMock).toHaveBeenCalledTimes(1);
    expect(firstMock).toHaveBeenCalledWith('pmtiles', expect.any(Function));

    // Mock mới không bị khóa bởi lần gọi mock trước đó.
    const secondMock = vi.fn();
    expect(ensurePmtilesProtocolRegistered(secondMock)).toBe(true);
    expect(secondMock).toHaveBeenCalledTimes(1);
  });

  it('allows local paths, same-origin URLs, direct data:, same-origin blob: and blocks external/bypass URLs', () => {
    const origin = 'http://localhost:5173';
    expect(transformLocalMapRequest('/maps/fonts/Noto/0-255.pbf', origin)).toEqual({
      url: 'http://localhost:5173/maps/fonts/Noto/0-255.pbf',
    });

    const allowedUrls = [
      LOCAL_PMTILES_URL,
      'http://localhost:5173/maps/evnspc-south-z12.pmtiles',
      'http://localhost:5173/maps/fonts/Noto%20Sans%20Regular/0-255.pbf',
      'pmtiles://http://localhost:5173/maps/evnspc-south-z12.pmtiles',
      'data:application/octet-stream;base64,',
      'blob:http://localhost:5173/test-id',
    ];
    for (const allowedUrl of allowedUrls) {
      expect(isLocalOnlyMapUrl(allowedUrl, origin)).toBe(true);
      expect(transformLocalMapRequest(allowedUrl, origin)).toEqual({ url: allowedUrl });
    }

    const blockedUrls = [
      '',
      '   ',
      'https://tile.openstreetmap.org/10/1/1.png',
      'https://mt0.google.com/vt/lyrs=m&x=1&y=1&z=10',
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/1/1/1',
      'pmtiles://https://build.protomaps.com/20260909.pmtiles',
      'pmtiles://data:application/octet-stream;base64,',
      '//basemaps.cartocdn.com/light_all/1/1/1.png',
      'http://127.0.0.1:5173/maps/a.pmtiles',
      '/\\evil.com/tile.png',
      'pmtiles:///\\evil.com/a.pmtiles',
      'blob:https://evil.com/test-id',
    ];
    for (const externalUrl of blockedUrls) {
      expect(isLocalOnlyMapUrl(externalUrl, origin)).toBe(false);
      expect(() => transformLocalMapRequest(externalUrl, origin)).toThrow(/local-only/i);
    }

    // Khi không có currentOrigin: chỉ chấp nhận đường dẫn tương đối nội bộ hoặc data: trực tiếp.
    expect(isLocalOnlyMapUrl(LOCAL_PMTILES_URL)).toBe(true);
    expect(isLocalOnlyMapUrl('/maps/evnspc-south-z12.pmtiles')).toBe(true);
    expect(isLocalOnlyMapUrl('data:application/octet-stream;base64,')).toBe(true);
    expect(isLocalOnlyMapUrl('http://localhost:5173/maps/evnspc-south-z12.pmtiles')).toBe(false);
    expect(isLocalOnlyMapUrl('blob:https://evil.com/test-id')).toBe(false);
    expect(isLocalOnlyMapUrl('/\\evil.com/tile.png')).toBe(false);
  });

  it('accepts valid synthetic coordinates including boundaries and valid negative values', () => {
    expect(isValidCoordinate(0, 0)).toBe(true);
    expect(isValidCoordinate(-90, -180)).toBe(true);
    expect(isValidCoordinate(90, 180)).toBe(true);
    expect(isValidCoordinate(-33.5, -70.25)).toBe(true);
    expect(isValidCoordinate(10.5, 106.5)).toBe(true);
  });

  it('rejects null, undefined, NaN, Infinity, out-of-range, and garbage strings safely', () => {
    const invalidCases: [unknown, unknown][] = [
      [null, 106.5],
      [10.5, undefined],
      [Number.NaN, 106.5],
      [10.5, Number.POSITIVE_INFINITY],
      [Number.NEGATIVE_INFINITY, 106.5],
      [90.001, 106.5],
      [-90.001, 106.5],
      [10.5, 180.001],
      [10.5, -180.001],
      ['10.5', '106.5'],
      ['not-a-coord', {}],
    ];
    for (const [lat, lng] of invalidCases) expect(isValidCoordinate(lat, lng)).toBe(false);
  });

  it('filters mixed datasets without throwing, dropping valid records, or logging coordinates', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const snapshot = [
      { id: 'syn-1', latitude: 10.25, longitude: 106.25 },
      { id: 'bad-nan', latitude: Number.NaN, longitude: 106.25 },
      { id: 'bad-range', latitude: 999, longitude: 106.25 },
      { id: 'bad-null', latitude: null as unknown as number, longitude: 106.25 },
      { id: 'syn-2', latitude: 11.75, longitude: 107.25 },
    ];
    expect(filterValidCoordinates(snapshot, (item) => item).map((item) => item.id)).toEqual([
      'syn-1',
      'syn-2',
    ]);
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('builds local PMTiles style and schematic fallback style with zero external http(s) URLs', () => {
    const basemapStyle = buildLocalBasemapStyle();
    assertZeroExternalUrls(basemapStyle);
    expect(basemapStyle.glyphs).toBe(LOCAL_GLYPHS_URL);
    const basemap = basemapStyle.sources['basemap'];
    expect(basemap?.type).toBe('vector');
    if (basemap?.type === 'vector') expect(basemap.url).toBe(LOCAL_PMTILES_URL);

    const schematicStyle = buildLocalSchematicStyle();
    assertZeroExternalUrls(schematicStyle);
    expect(schematicStyle.glyphs).toBeUndefined();
    expect(schematicStyle.sources['schematic-grid']?.type).toBe('geojson');
    expect(buildLocalGisStyle('schematic')).toEqual(schematicStyle);
  });

  it('switches to schematic mode outside EVNSPC coverage or on PMTiles/WebGL error without online fallback', () => {
    expect(isWithinEvnspcCoverage(10.5, 106.5)).toBe(true);
    expect(isWithinEvnspcCoverage(21.0, 105.8)).toBe(false);
    expect(resolveLocalMapMode([{ latitude: 10.5, longitude: 106.5 }])).toBe('pmtiles');
    // FE-REQ-206 FR-001 supersede FE-REQ-004: điểm ngoài vùng phủ không làm tụt cả bản đồ (Human Owner duyệt 2026-12-07).
    expect(resolveLocalMapMode([{ latitude: 21.0, longitude: 105.8 }])).toBe('pmtiles');
    expect(resolveLocalMapMode([{ latitude: 10.5, longitude: 106.5 }], 'schematic')).toBe(
      'schematic',
    );

    let errorHandler: ((event?: { error?: { name?: string } }) => void) | null = null;
    const setStyle = vi.fn();
    const fakeMap = {
      on: vi.fn((event: string, handler: (event?: { error?: { name?: string } }) => void) => {
        if (event === 'error') errorHandler = handler;
      }),
      setStyle,
    } as unknown as Pick<MapLibreMap, 'on' | 'setStyle'>;
    const onFallback = vi.fn();

    attachLocalPmtilesFallback(fakeMap, 'pmtiles', onFallback);
    // AbortError khi pan/zoom nhanh không được làm tụt nhầm sang schematic.
    errorHandler!({ error: { name: 'AbortError' } });
    expect(setStyle).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();

    errorHandler!({ error: { name: 'Error' } });
    errorHandler!();
    expect(setStyle).toHaveBeenCalledTimes(1);
    assertZeroExternalUrls(setStyle.mock.calls[0][0] as StyleSpecification);
    expect(onFallback).toHaveBeenCalledTimes(1);

    const container = document.createElement('div');
    const onWebGlFallback = vi.fn();
    expect(
      createLocalGisMap(container, { mode: 'pmtiles', onFallbackToSchematic: onWebGlFallback }),
    ).toBeNull();
    expect(container.dataset['gisFallback']).toBe('schematic');
    expect(onWebGlFallback).toHaveBeenCalledTimes(1);
  });
});

function createFakeRouteMap(initialStyleReady: boolean) {
  let styleReady = initialStyleReady;
  const sources = new Map<string, { data: unknown; setData: ReturnType<typeof vi.fn> }>();
  const layers = new Map<string, Record<string, unknown>>();
  const listeners = new Map<string, (() => void)[]>();

  const map = {
    isStyleLoaded: vi.fn(() => false),
    getSource: vi.fn((id: string) => sources.get(id)),
    addSource: vi.fn((id: string, spec: { data: unknown }) => {
      if (!styleReady) throw new Error('Style is not done loading.');
      const entry = {
        data: spec.data,
        setData: vi.fn((next: unknown) => {
          entry.data = next;
        }),
      };
      sources.set(id, entry);
    }),
    getLayer: vi.fn((id: string) => layers.get(id)),
    addLayer: vi.fn((layer: Record<string, unknown>) => {
      if (!styleReady) throw new Error('Style is not done loading.');
      layers.set(String(layer['id']), layer);
    }),
    setPaintProperty: vi.fn(),
    on: vi.fn((event: string, handler: () => void) => {
      const list = listeners.get(event) ?? [];
      list.push(handler);
      listeners.set(event, list);
    }),
    setStyleReady(ready: boolean) {
      styleReady = ready;
    },
    wipeStyle() {
      sources.clear();
      layers.clear();
    },
    emit(event: string) {
      for (const handler of listeners.get(event) ?? []) handler();
    },
  };

  return { map, sources, layers };
}

describe('setLocalGisRouteLine', () => {
  const p1: [number, number] = [106.7, 10.78];
  const p2: [number, number] = [106.71, 10.79];
  const p3: [number, number] = [106.72, 10.8];

  it('draws and updates the dashed line immediately even when map.isStyleLoaded() is false', () => {
    const { map, sources, layers } = createFakeRouteMap(true);
    const mapArg = map as unknown as MapLibreMap;

    setLocalGisRouteLine(mapArg, [p1, p2], { color: '#1d4f91', width: 3 });

    expect(map.addSource).toHaveBeenCalledTimes(1);
    expect(map.addLayer).toHaveBeenCalledTimes(1);
    const layer = layers.get('uav-local-route') as { paint?: Record<string, unknown> } | undefined;
    expect(layer?.paint?.['line-dasharray']).toEqual([2, 2]);
    expect(layer?.paint?.['line-color']).toBe('#1d4f91');

    setLocalGisRouteLine(mapArg, [p2, p3]);
    expect(map.addSource).toHaveBeenCalledTimes(1);
    expect(sources.get('uav-local-route')?.setData).toHaveBeenCalledTimes(1);
    const updatedData = sources.get('uav-local-route')?.data as {
      features: { geometry: { coordinates: unknown[] } }[];
    };
    expect(updatedData.features[0].geometry.coordinates).toEqual([p2, p3]);
  });

  it('waits for style.load when stylesheet is not ready and applies only the latest coordinates', () => {
    const { map, sources, layers } = createFakeRouteMap(false);
    const mapArg = map as unknown as MapLibreMap;

    setLocalGisRouteLine(mapArg, []);
    setLocalGisRouteLine(mapArg, [p1, p2]);
    expect(sources.size).toBe(0);
    expect(layers.size).toBe(0);

    map.setStyleReady(true);
    map.emit('style.load');

    expect(layers.has('uav-local-route')).toBe(true);
    const appliedData = sources.get('uav-local-route')?.data as {
      features: { geometry: { coordinates: unknown[] } }[];
    };
    expect(appliedData.features).toHaveLength(1);
    expect(appliedData.features[0].geometry.coordinates).toEqual([p1, p2]);
  });

  it('re-applies the latest dashed route on subsequent style.load after setStyle without duplicate listeners', () => {
    const { map, sources, layers } = createFakeRouteMap(true);
    const mapArg = map as unknown as MapLibreMap;

    setLocalGisRouteLine(mapArg, [p1, p2]);
    setLocalGisRouteLine(mapArg, [p1, p2, p3]);
    expect(map.on).toHaveBeenCalledTimes(1);

    map.wipeStyle();
    expect(sources.size).toBe(0);
    expect(layers.size).toBe(0);

    map.emit('style.load');
    expect(layers.has('uav-local-route')).toBe(true);
    const restoredData = sources.get('uav-local-route')?.data as {
      features: { geometry: { coordinates: unknown[] } }[];
    };
    expect(restoredData.features[0].geometry.coordinates).toEqual([p1, p2, p3]);
  });
});

describe('setLocalGisLines (FE-REQ-201 span layer)', () => {
  const a: [number, number] = [106.7, 10.78];
  const b: [number, number] = [106.71, 10.79];
  const c: [number, number] = [106.72, 10.8];

  it('draws many solid LineStrings in one local GeoJSON source and skips paths with < 2 vertices', () => {
    const { map, sources, layers } = createFakeRouteMap(true);
    const mapArg = map as unknown as MapLibreMap;

    setLocalGisLines(mapArg, [[a, b], [b, c], [c]], {
      sourceId: 'gis-span-lines',
      color: '#10387d',
      width: 2,
    });

    const layer = layers.get('gis-span-lines') as { paint?: Record<string, unknown> } | undefined;
    expect(layer?.paint?.['line-dasharray']).toBeUndefined();
    expect(layer?.paint?.['line-color']).toBe('#10387d');
    const data = sources.get('gis-span-lines')?.data as {
      features: { geometry: { coordinates: unknown[] } }[];
    };
    expect(data.features.map((feature) => feature.geometry.coordinates)).toEqual([
      [a, b],
      [b, c],
    ]);
  });

  it('hides the layer with an empty set and restores it after a style switch', () => {
    const { map, sources } = createFakeRouteMap(true);
    const mapArg = map as unknown as MapLibreMap;

    setLocalGisLines(mapArg, [[a, b]], { sourceId: 'gis-span-lines' });
    setLocalGisLines(mapArg, [], { sourceId: 'gis-span-lines' });
    const hidden = sources.get('gis-span-lines')?.data as { features: unknown[] };
    expect(hidden.features).toHaveLength(0);

    setLocalGisLines(mapArg, [[a, c]], { sourceId: 'gis-span-lines' });
    map.wipeStyle();
    map.emit('style.load');
    const restored = sources.get('gis-span-lines')?.data as {
      features: { geometry: { coordinates: unknown[] } }[];
    };
    expect(restored.features[0].geometry.coordinates).toEqual([a, c]);
  });
});

/** FE-REQ-207-gis-anchor bản chốt FR-010: nền nhạt opt-in cho /gis; bản đồ khác giữ style cũ; maxBounds = vùng phủ PMTiles. */
describe('FE-REQ-207 FR-010 nền nhạt /gis và giới hạn vùng phủ', () => {
  interface BasemapLayer {
    id: string;
    filter?: unknown;
    layout?: Record<string, unknown>;
    paint?: Record<string, unknown>;
  }
  const layersOf = (style: StyleSpecification): BasemapLayer[] => style.layers as unknown as BasemapLayer[];
  const find = (style: StyleSpecification, id: string) => layersOf(style).find((layer) => layer.id === id);
  const visible = (layer: BasemapLayer | undefined): boolean =>
    Boolean(layer) && layer?.layout?.['visibility'] !== 'none';

  it('mặc định (không tham số) giữ nguyên style cũ cho mission/assessment', () => {
    const base = buildLocalBasemapStyle();
    expect(buildLocalBasemapStyle({})).toEqual(base);
    expect(find(base, 'roads')?.filter).toBeUndefined();
    expect(visible(find(base, 'road-labels'))).toBe(true);
    expect(visible(find(base, 'boundaries'))).toBe(true);
  });

  it('variant light: nền xám nhạt; giữ sông, tên địa danh, đường chính; ẩn ranh giới và nhãn đường nhỏ', () => {
    const light = buildLocalBasemapStyle({ variant: 'light' });
    const background = String(find(light, 'background')?.paint?.['background-color']).replace('#', '');
    const rgb = [0, 2, 4].map((start) => parseInt(background.slice(start, start + 2), 16));
    expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThanOrEqual(10);
    expect(Math.min(...rgb)).toBeGreaterThanOrEqual(220);
    expect(visible(find(light, 'water'))).toBe(true);
    expect(visible(find(light, 'place-labels'))).toBe(true);
    expect(visible(find(light, 'roads'))).toBe(true);
    expect(find(light, 'roads')?.filter).toBeDefined();
    expect(visible(find(light, 'boundaries'))).toBe(false);
    const roadLabels = find(light, 'road-labels');
    if (visible(roadLabels)) expect(roadLabels?.filter).toBeDefined();
  });

  it('variant light chỉ dùng tài nguyên local (HC-01)', () => {
    const light = buildLocalBasemapStyle({ variant: 'light' });
    expect(light.glyphs).toBe(LOCAL_GLYPHS_URL);
    expect(JSON.stringify(light)).not.toMatch(/https?:\/\//);
  });

  it('localCoverageMaxBounds = EVNSPC_COVERAGE_BOUNDS dạng [[minLng, minLat], [maxLng, maxLat]]', () => {
    expect(localCoverageMaxBounds()).toEqual([
      [102.0, 8.0],
      [109.6, 16.2],
    ]);
  });
});
