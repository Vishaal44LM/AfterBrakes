const GOOGLE_MAPS_ROADMAP_TILES = 'https://mt{s}.google.com/vt/lyrs=m&hl=en&gl=IN&x={x}&y={y}&z={z}';
const OSM_FALLBACK_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/**
 * Attaches high-detail Google Maps roadmap tiles (areas, streets, restaurants,
 * supermarkets, transit stations, landmarks) with automatic fallback to OSM if
 * tiles fail in a restricted network environment.
 */
export function addDetailedMapTileLayer(map: any, L: any) {
  const layer = L.tileLayer(GOOGLE_MAPS_ROADMAP_TILES, {
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 21,
    maxNativeZoom: 20,
    attribution: '&copy; Google Maps',
  });

  let errorCount = 0;
  let loadedAny = false;
  let switchedToFallback = false;

  layer.on('tileload', () => {
    loadedAny = true;
  });

  layer.on('tileerror', () => {
    errorCount += 1;
    if (!loadedAny && !switchedToFallback && errorCount >= 4) {
      switchedToFallback = true;
      layer.options.subdomains = ['a', 'b', 'c'];
      layer.options.maxNativeZoom = 19;
      layer.setUrl(OSM_FALLBACK_TILES);
    }
  });

  layer.addTo(map);
  return layer;
}
