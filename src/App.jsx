import { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  ZoomControl,
  GeoJSON,
  Marker,
  Popup,
  Tooltip,
  useMap,
} from 'react-leaflet';

import { divIcon } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './App.css';

const DIRE_DAWA = [9.5913, 41.8566];

const GEOJSON_OVERLAYS = {
  buildings: {
    name: 'Buildings',
    file: 'dire-dawa-buildings-sample.geojson',
    description: '2,029 building features · sample',
  },
  facilities: {
    name: 'Public facilities',
    file: 'dire-dawa-facilities-sample.geojson',
    description: '49 facility areas · sample',
  },
  landuse: {
    name: 'Land use',
    file: 'dire-dawa-landuse-sample.geojson',
    description: '198 land-use areas · sample',
  },
  natural: {
    name: 'Natural features',
    file: 'dire-dawa-natural-sample.geojson',
    description: '9 natural areas · sample',
  },
};

const MAP_LAYERS = {
  street: {
    name: 'Map',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  },
  satellite: {
    name: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Sources: <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics, and the GIS User Community',
  },
};

const CATEGORY_NAMES = {
  hospital: 'Hospital',
  pharmacy: 'Pharmacy',
  school: 'School',
  college: 'College',
  university: 'University',
};

function getPlaceName(properties) {
  const names = Object.entries(properties)
    .filter(([key, value]) =>
      (key === 'name' || key.startsWith('name:')) &&
      typeof value === 'string' &&
      value.trim() &&
      value.trim().toLowerCase() !== 'unnamed'
    );

  const preferred =
    names.find(([key]) => key === 'name') ||
    names.find(([key]) => key === 'name:en') ||
    names[0];

  return preferred?.[1] ||
    CATEGORY_NAMES[properties.amenity] ||
    properties.amenity ||
    'Unnamed place';
}

function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getGeometrySearchPosition(geometry) {
  if (!geometry || !geometry.coordinates) return null;

  const collectPositions = (value, positions = []) => {
    if (
      Array.isArray(value) &&
      value.length >= 2 &&
      typeof value[0] === 'number' &&
      typeof value[1] === 'number'
    ) {
      positions.push(value);
    } else if (Array.isArray(value)) {
      value.forEach((item) => collectPositions(item, positions));
    }
    return positions;
  };

  const positions = collectPositions(geometry.coordinates);
  if (!positions.length) return null;

  if (geometry.type === 'Point') {
    return { lat: positions[0][1], lng: positions[0][0] };
  }

  if (geometry.type === 'LineString') {
    const middle = positions[Math.floor(positions.length / 2)];
    return { lat: middle[1], lng: middle[0] };
  }

  const minLng = Math.min(...positions.map((point) => point[0]));
  const maxLng = Math.max(...positions.map((point) => point[0]));
  const minLat = Math.min(...positions.map((point) => point[1]));
  const maxLat = Math.max(...positions.map((point) => point[1]));

  return {
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2,
  };
}

function getGroup(category) {
  if (['hospital', 'pharmacy'].includes(category)) return 'healthcare';
  if (['school', 'college', 'university'].includes(category)) return 'education';
  return 'other';
}

function getRoadStyle(feature) {
  const type = feature.properties?.highway || '';

  const styles = {
    motorway: { color: '#d45b36', weight: 4.5 },
    trunk: { color: '#df713b', weight: 4 },
    primary: { color: '#e39a43', weight: 3.8 },
    secondary: { color: '#e7bd65', weight: 3 },
    tertiary: { color: '#d8aa72', weight: 2.4 },
    residential: { color: '#f1eee5', weight: 1.6 },
    unclassified: { color: '#dedbd2', weight: 1.5 },
    service: { color: '#c9c6bd', weight: 1.2 },
    track: { color: '#b99a70', weight: 1.4 },
    path: { color: '#a99b82', weight: 1 },
    footway: { color: '#b8ad9c', weight: 1 },
  };

  const selected = styles[type] || {
    color: '#c9c6bd',
    weight: 1.2,
  };

  return {
    ...selected,
    opacity: 0.9,
    lineCap: 'round',
    lineJoin: 'round',
  };
}

function bindRoadPopup(feature, layer) {
  const properties = feature.properties || {};
  const popup = document.createElement('div');

  const heading = document.createElement('strong');
  heading.textContent =
    properties.name || 'Unnamed road';
  popup.appendChild(heading);

  const detail = document.createElement('div');
  detail.textContent =
    `Road class: ${properties.highway || 'Unclassified'}`;
  popup.appendChild(detail);

  layer.bindPopup(popup);
}

function getOverlayStyle(id) {
  const styles = {
    buildings: {
      color: '#64748b',
      weight: 0.7,
      fillColor: '#94a3b8',
      fillOpacity: 0.25,
    },
    facilities: {
      color: '#0f766e',
      weight: 1.4,
      fillColor: '#14b8a6',
      fillOpacity: 0.22,
    },
    landuse: {
      color: '#b7791f',
      weight: 1,
      fillColor: '#eab308',
      fillOpacity: 0.18,
    },
    natural: {
      color: '#15803d',
      weight: 1.2,
      fillColor: '#4ade80',
      fillOpacity: 0.2,
    },
  };

  return styles[id] || {
    color: '#64748b',
    weight: 1,
    fillOpacity: 0.2,
  };
}

function bindOverlayPopup(feature, layer) {
  const properties = feature.properties || {};
  const popup = document.createElement('div');

  const heading = document.createElement('strong');
  heading.textContent =
    properties.name ||
    properties['name:en'] ||
    properties.amenity ||
    properties.building ||
    properties.landuse ||
    properties.natural ||
    properties.leisure ||
    'Mapped feature';

  popup.appendChild(heading);

  const fields = [
    ['Building', properties.building],
    ['Facility', properties.amenity],
    ['Land use', properties.landuse],
    ['Natural feature', properties.natural],
    ['Leisure', properties.leisure],
  ];

  fields.forEach(([label, value]) => {
    if (!value || value === 'yes') return;

    const detail = document.createElement('div');
    detail.textContent = `${label}: ${value}`;
    popup.appendChild(detail);
  });

  layer.bindPopup(popup);
}

function BoundaryLayer({ data }) {
  if (!data) return null;

  return (
    <GeoJSON
      data={data}
      style={{
        color: '#e59b36',
        weight: 3,
        opacity: 0.9,
        fillColor: '#e59b36',
        fillOpacity: 0.04,
      }}
    />
  );
}

function PlaceMarkers({ places, onSelect, selectedPlace }) {
  return (
    <>
      {places.map((place) => {
        const p = place.properties || {};
        const type = String(p.amenity || '').toLowerCase();

        let color = '#D97706';
        let symbol = '📍';

        if (['hospital', 'clinic', 'doctors'].includes(type)) {
          color = '#DC2626';
          symbol = '✚';
        } else if (type === 'pharmacy') {
          color = '#16A34A';
          symbol = '+';
        } else if (type === 'school') {
          color = '#2563EB';
          symbol = 'S';
        } else if (['college', 'university'].includes(type)) {
          color = '#7C3AED';
          symbol = 'U';
        }

        const isSelected =
          selectedPlace?.properties?.osm_type === p.osm_type &&
          selectedPlace?.properties?.osm_id === p.osm_id;

        const placeName = getPlaceName(p);

        const icon = divIcon({
          className: 'category-div-icon',
          html: `<div class="category-pin" style="--pin-color:${color}"><span>${symbol}</span></div>`,
          iconSize: [32, 40],
          iconAnchor: [16, 38],
          popupAnchor: [0, -34],
        });

        return (
          <Marker
            key={`${p.osm_type}-${p.osm_id}`}
            position={[
              place.geometry.coordinates[1],
              place.geometry.coordinates[0],
            ]}
            icon={icon}
            eventHandlers={{
              click: () => onSelect(place),
            }}
          >
            <Popup>
              <div className="place-popup">
                <strong>{placeName}</strong>
                <span>{CATEGORY_NAMES[p.amenity] || p.amenity || 'Other place'}</span>
              </div>
            </Popup>

            {isSelected && (
              <Tooltip permanent direction="top" className="place-name-tooltip">
                {placeName}
              </Tooltip>
            )}
          </Marker>
        );
      })}
    </>
  );
}

function App() {
  const [layer, setLayer] = useState('street');
  const [filter, setFilter] = useState('all');
  const [boundary, setBoundary] = useState(null);
  const [places, setPlaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState('');
  const [search, setSearch] = useState('');
  const [searchData, setSearchData] = useState(null);
  const [searchDataLoading, setSearchDataLoading] = useState(false);
  const [searchDataError, setSearchDataError] = useState('');
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [locationMessage, setLocationMessage] = useState('');


  const [roadsVisible, setRoadsVisible] = useState(false);
  const [roadsData, setRoadsData] = useState(null);
  const [roadsLoading, setRoadsLoading] = useState(false);
  const [roadsError, setRoadsError] = useState('');

  const [overlayVisibility, setOverlayVisibility] = useState({
    buildings: false,
    facilities: false,
    landuse: false,
    natural: false,
  });
  const [overlayData, setOverlayData] = useState({});
  const [overlayLoading, setOverlayLoading] = useState({});
  const [overlayErrors, setOverlayErrors] = useState({});


  async function loadSearchData() {
    if (searchData || searchDataLoading) return;

    setSearchDataLoading(true);
    setSearchDataError('');

    try {
      const base = import.meta.env.BASE_URL;
      const [roadsResponse, facilitiesResponse] = await Promise.all([
        fetch(`${base}data/dire-dawa-roads-sample.geojson`),
        fetch(`${base}data/dire-dawa-facilities-sample.geojson`),
      ]);

      if (!roadsResponse.ok || !facilitiesResponse.ok) {
        throw new Error('Could not load road and facility search data.');
      }

      const [roads, facilities] = await Promise.all([
        roadsResponse.json(),
        facilitiesResponse.json(),
      ]);

      if (
        roads.type !== 'FeatureCollection' ||
        !Array.isArray(roads.features) ||
        facilities.type !== 'FeatureCollection' ||
        !Array.isArray(facilities.features)
      ) {
        throw new Error('The search datasets have an invalid GeoJSON format.');
      }

      setSearchData({ roads, facilities });
    } catch (error) {
      console.error('Search data error:', error);
      setSearchDataError(error.message);
    } finally {
      setSearchDataLoading(false);
    }
  }

  function handleLocateMe() {
    if (!window.isSecureContext) {
      setLocationMessage('Location requires HTTPS or localhost.');
      return;
    }

    if (!navigator.geolocation) {
      setLocationMessage('Location is not supported by this browser.');
      return;
    }

    setLocationMessage('Finding your location...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };

        setUserLocation(location);
        setLocationMessage('Your location is shown on the map.');

        window.dispatchEvent(
          new CustomEvent('dire-dawa-go-to-location', {
            detail: location,
          })
        );
      },
      (error) => {
        let message = 'Could not determine your location.';

        if (error.code === 1) {
          message = 'Location permission was denied. Allow it in browser settings.';
        } else if (error.code === 2) {
          message = 'Your location is currently unavailable.';
        } else if (error.code === 3) {
          message = 'Location request timed out. Please try again.';
        }

        setLocationMessage(message);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 30000,
      }
    );
  }

  const currentLayer = MAP_LAYERS[layer];

  useEffect(() => {
    async function loadMapData() {
      try {
        const base = import.meta.env.BASE_URL;

        const [boundaryResponse, placesResponse] = await Promise.all([
          fetch(`${base}data/dire-dawa-administration.geojson`),
          fetch(`${base}data/dire-dawa-education-health.geojson`),
        ]);

        if (!boundaryResponse.ok || !placesResponse.ok) {
          throw new Error('Could not load one or more map data files.');
        }

        const [boundaryData, placesData] = await Promise.all([
          boundaryResponse.json(),
          placesResponse.json(),
        ]);

        setBoundary(boundaryData);
        setPlaces(placesData.features || []);
      } catch (error) {
        console.error('Map data error:', error);
        setDataError(error.message);
      } finally {
        setLoading(false);
      }
    }

    loadMapData();
  }, []);

  const counts = useMemo(() => ({
    all: places.length,
    education: places.filter(
      (p) => getGroup(p.properties.amenity) === 'education'
    ).length,
    healthcare: places.filter(
      (p) => getGroup(p.properties.amenity) === 'healthcare'
    ).length,
  }), [places]);

  const visiblePlaces = useMemo(() => {
    const query = normalizeSearchText(search);
    const results = [];

    places.forEach((place, index) => {
      const p = place.properties || {};
      const group = getGroup(p.amenity);
      const position = getGeometrySearchPosition(place.geometry);

      if (!position) return;

      results.push({
        ...place,
        ...position,
        resultId: `place-${p.osm_type || 'item'}-${p.osm_id || index}`,
        displayName: getPlaceName(p),
        categoryLabel: CATEGORY_NAMES[p.amenity] || p.amenity || 'Mapped place',
        resultGroup: group,
        searchType: 'place',
      });
    });

    if (searchData) {
      searchData.facilities.features.forEach((feature, index) => {
        const p = feature.properties || {};
        const name = getPlaceName(p);
        const position = getGeometrySearchPosition(feature.geometry);

        if (!position || name === 'Unnamed place') return;

        const aliases = [];
        if (name.includes('ብሄራዊ ቤተ መንግስት')) {
          aliases.push('National Betemengist', 'National Palace');
        }

        results.push({
          ...feature,
          ...position,
          resultId: `facility-${p.osm_type || 'item'}-${p.osm_id || index}`,
          displayName: name,
          categoryLabel: p.amenity || p.leisure || p.building || 'Public facility',
          resultGroup: 'other',
          searchType: 'facility',
          searchAliases: aliases,
        });
      });

      const roadsByName = new Map();

      searchData.roads.features.forEach((feature) => {
        const p = feature.properties || {};
        if (typeof p.name !== 'string' || !p.name.trim()) return;

        const key = normalizeSearchText(p.name);
        const current = roadsByName.get(key);
        const coordinateCount = getGeometrySearchPosition(feature.geometry)
          ? JSON.stringify(feature.geometry.coordinates).length
          : 0;

        if (!current || coordinateCount > current.coordinateCount) {
          roadsByName.set(key, { feature, coordinateCount });
        }
      });

      roadsByName.forEach(({ feature }, key) => {
        const p = feature.properties || {};
        const position = getGeometrySearchPosition(feature.geometry);
        if (!position) return;

        results.push({
          ...feature,
          ...position,
          resultId: `road-${key}`,
          displayName: p.name,
          categoryLabel: 'Road',
          resultGroup: 'other',
          searchType: 'road',
        });
      });
    }

    return results.filter((place) => {
      const matchesFilter =
        filter === 'all' ||
        (place.searchType === 'place' && place.resultGroup === filter);

      const p = place.properties || {};
      const searchableValues = [
        place.displayName,
        place.categoryLabel,
        ...(place.searchAliases || []),
        ...Object.entries(p)
          .filter(([key]) => key === 'name' || key.startsWith('name:'))
          .map(([, value]) => value),
        p.amenity,
        p.healthcare,
        p.highway,
      ];

      return matchesFilter &&
        (!query || normalizeSearchText(searchableValues.join(' ')).includes(query));
    });
  }, [places, filter, search, searchData]);

  async function handleRoadsToggle(event) {
    const enabled = event.target.checked;
    setRoadsVisible(enabled);

    if (!enabled || roadsData || roadsLoading) return;

    setRoadsLoading(true);
    setRoadsError('');

    try {
      const base = import.meta.env.BASE_URL;
      const response = await fetch(
        `${base}data/dire-dawa-roads-sample.geojson`
      );

      if (!response.ok) {
        throw new Error('Could not load the roads dataset.');
      }

      const data = await response.json();

      if (!Array.isArray(data.features)) {
        throw new Error('The roads dataset has an invalid format.');
      }

      setRoadsData(data);
    } catch (error) {
      console.error('Road layer error:', error);
      setRoadsError(error.message);
      setRoadsVisible(false);
    } finally {
      setRoadsLoading(false);
    }
  }

  async function handleOverlayToggle(id, enabled) {
    setOverlayVisibility((current) => ({
      ...current,
      [id]: enabled,
    }));

    if (!enabled || overlayData[id] || overlayLoading[id]) return;

    setOverlayLoading((current) => ({
      ...current,
      [id]: true,
    }));
    setOverlayErrors((current) => ({
      ...current,
      [id]: '',
    }));

    try {
      const base = import.meta.env.BASE_URL;
      const response = await fetch(
        `${base}data/${GEOJSON_OVERLAYS[id].file}`
      );

      if (!response.ok) {
        throw new Error(`Could not load ${GEOJSON_OVERLAYS[id].name}.`);
      }

      const data = await response.json();

      if (
        data.type !== 'FeatureCollection' ||
        !Array.isArray(data.features)
      ) {
        throw new Error('This GeoJSON dataset has an invalid format.');
      }

      setOverlayData((current) => ({
        ...current,
        [id]: data,
      }));
    } catch (error) {
      console.error(`${id} layer error:`, error);

      setOverlayErrors((current) => ({
        ...current,
        [id]: error.message,
      }));

      setOverlayVisibility((current) => ({
        ...current,
        [id]: false,
      }));
    } finally {
      setOverlayLoading((current) => ({
        ...current,
        [id]: false,
      }));
    }
  }

  function selectPlace(place) {
    setSelectedPlace(place);
  }

  function goToPlace(place) {
    const position =
      Number.isFinite(place.lat) && Number.isFinite(place.lng)
        ? { lat: place.lat, lng: place.lng }
        : getGeometrySearchPosition(place.geometry);

    if (!position) return;

    window.dispatchEvent(
      new CustomEvent('dire-dawa-go-to-place', {
        detail: {
          lat: position.lat,
          lng: position.lng,
        },
      })
    );

    setSelectedPlace(place);
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
        <div className="sidebar-brand">
          <a className="brand" href={import.meta.env.BASE_URL}>
            <span className="brand-mark">D</span>
            <span>
              <strong>Dire Smart</strong>
              <small>LOCAL INTELLIGENCE MAP</small>
            </span>
          </a>

          <button
            className="icon-button sidebar-toggle"
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            ×
          </button>
        </div>

        <div className="sidebar-content">
<div className="sidebar-section">
            <div className="section-title">
              <h2>Explore</h2>
              <span>{places.length} places</span>
            </div>

            <div className="category-list">
              <button
                className={filter === 'all' ? 'category-button active' : 'category-button'}
                onClick={() => setFilter('all')}
                type="button"
              >
                <span className="category-icon">⌖</span>
                <span>All places</span>
                <span className="category-count">{counts.all}</span>
              </button>

              <button
                className={filter === 'education' ? 'category-button active' : 'category-button'}
                onClick={() => setFilter('education')}
                type="button"
              >
                <span className="category-icon education-icon">▤</span>
                <span>Education</span>
                <span className="category-count">{counts.education}</span>
              </button>

              <button
                className={filter === 'healthcare' ? 'category-button active' : 'category-button'}
                onClick={() => setFilter('healthcare')}
                type="button"
              >
                <span className="category-icon healthcare-icon">✚</span>
                <span>Healthcare</span>
                <span className="category-count">{counts.healthcare}</span>
              </button>
            </div>
          </div>

          <div className="sidebar-section map-layers-section">
            <div className="section-title">
              <h2>Map layers</h2>
              <span>GIS data</span>
            </div>

            <label className="gis-layer-option">
              <span className="gis-layer-main">
                <input
                  type="checkbox"
                  checked={roadsVisible}
                  onChange={handleRoadsToggle}
                />
                <span className="gis-layer-copy">
                  <strong>Road network</strong>
                  <small>3,853 road features</small>
                </span>
              </span>

              {roadsLoading && (
                <span className="gis-layer-status">Loading...</span>
              )}
            </label>

            {roadsError && (
              <p className="gis-layer-error">{roadsError}</p>
            )}

            {Object.entries(GEOJSON_OVERLAYS).map(([id, config]) => (
              <div className="gis-layer-entry" key={id}>
                <label className="gis-layer-option">
                  <span className="gis-layer-main">
                    <input
                      type="checkbox"
                      checked={overlayVisibility[id]}
                      disabled={overlayLoading[id]}
                      onChange={(event) =>
                        handleOverlayToggle(id, event.target.checked)
                      }
                    />
                    <span className="gis-layer-copy">
                      <strong>{config.name}</strong>
                      <small>{config.description}</small>
                    </span>
                  </span>

                  <span className="gis-layer-status">
                    {overlayLoading[id]
                      ? 'Loading...'
                      : overlayData[id]
                        ? 'Loaded'
                        : ''}
                  </span>
                </label>

                {overlayErrors[id] && (
                  <p className="gis-layer-error">{overlayErrors[id]}</p>
                )}
              </div>
            ))}

            <p className="gis-coverage-note">
              Partial coverage: current GIS sample represents a
              western area, not the entire Dire Dawa administration.
            </p>
          </div>

          <div className="sidebar-bottom">
            <span className="status-dot" />
            Community mapping project
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <section className="map-workspace">
        <div className="map-top-controls">
          {!sidebarOpen && (
            <button
              className="floating-button menu-button"
              onClick={() => setSidebarOpen(true)}
              type="button"
              aria-label="Open sidebar"
            >
              ☰
            </button>
          )}

          <div className="map-location-label">
            <span className="status-dot" />
            Dire Dawa, Ethiopia
          </div>
        </div>

          <div className="map-search-container">
            <div className="map-search-box">
              <span className="search-symbol" aria-hidden="true">⌕</span>
              <input
                type="search"
                value={search}
                placeholder="Search places in Dire Dawa"
                aria-label="Search places in Dire Dawa"
                aria-expanded={Boolean(searchOpen && search.trim())}
                onFocus={() => setSearchOpen(true)}
                onChange={(event) => {
                  const value = event.target.value;
                  setSearch(value);
                  if (value.trim().length >= 2) loadSearchData();
                  setSearchOpen(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSearchOpen(false);
                  if (event.key === 'Enter' && visiblePlaces[0]) {
                    goToPlace(visiblePlaces[0]);
                    setSearchOpen(false);
                  }
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSearchOpen(false);
                  }}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            {searchOpen && search.trim() && (
                <div className="search-suggestions">
                  {searchDataLoading && (
                    <p className="search-no-results">Loading roads and landmarks…</p>
                  )}
                  {searchDataError && (
                    <p className="search-no-results">{searchDataError}</p>
                  )}
                  {visiblePlaces.length > 0 ? (
                    visiblePlaces.slice(0, 8).map((place) => (
                      <button
                        type="button"
                        className="search-suggestion"
                        key={place.resultId}
                        onClick={() => {
                          goToPlace(place);
                          setSearchOpen(false);
                        }}
                      >
                        <span className={`result-dot ${place.resultGroup}`} />
                        <span className="result-text">
                          <strong>{place.displayName}</strong>
                          <small>{place.categoryLabel}</small>
                        </span>
                        <span className="result-arrow">›</span>
                      </button>
                    ))
                  ) : (
                    !searchDataLoading &&
                    !searchDataError &&
                    search.trim().length >= 2 && (
                      <p className="search-no-results">No matching places found.</p>
                    )
                  )}
                </div>
              )}
            </div>
          <div className="map-style-control">
          <button
            type="button"
            className={layer === 'street' ? 'style-button active' : 'style-button'}
            onClick={() => setLayer('street')}
          >
            <span className="style-preview street-preview">▤</span>
            Map
          </button>

          <button
            type="button"
            className={layer === 'satellite' ? 'style-button active' : 'style-button'}
            onClick={() => setLayer('satellite')}
          >
            <span className="style-preview satellite-preview">▧</span>
            Satellite
          </button>
        </div>

        <div className="map-status">
          {loading ? 'Loading map...' : `${places.length} mapped places`}
        </div>

        <div className="location-control">
          <button
            type="button"
            className="location-button"
            onClick={handleLocateMe}
            aria-label="Here you are"
            title="Here you are"
          >
            ◎
          </button>
          {locationMessage && (
            <div className="location-feedback" role="status">
              {locationMessage}
            </div>
          )}
        </div>

        {dataError && (
          <div className="map-error">
            Map data could not be loaded: {dataError}
          </div>
        )}

        <MapContainer
          center={DIRE_DAWA}
          zoom={14}
          minZoom={8}
          maxZoom={19}
          scrollWheelZoom={true}
          zoomControl={false}
          className="dire-map"
        >
          <TileLayer
            key={layer}
            attribution={currentLayer.attribution}
            url={currentLayer.url}
            maxZoom={19}
          />

          {boundary && <BoundaryLayer data={boundary} />}

          {roadsVisible && roadsData && (
            <GeoJSON
              data={roadsData}
              style={getRoadStyle}
              onEachFeature={bindRoadPopup}
            />
          )}

          {Object.entries(GEOJSON_OVERLAYS).map(([id]) => (
            overlayVisibility[id] && overlayData[id] ? (
              <GeoJSON
                key={id}
                data={overlayData[id]}
                style={getOverlayStyle(id)}
                onEachFeature={bindOverlayPopup}
              />
            ) : null
          ))}

          <PlaceMarkers places={[]}
            onSelect={selectPlace}
            selectedPlace={selectedPlace}
          />

          {selectedPlace &&
            Number.isFinite(selectedPlace.lat) &&
            Number.isFinite(selectedPlace.lng) && (
              <Marker
                position={[selectedPlace.lat, selectedPlace.lng]}
                icon={divIcon({
                  className: 'location-pin-icon',
                  html: '<div class="location-pin location-pin-selected">📍</div>',
                  iconSize: [42, 42],
                  iconAnchor: [21, 40],
                  popupAnchor: [0, -36],
                })}
              >
                <Tooltip
                  permanent
                  direction="top"
                  offset={[0, -34]}
                  opacity={1}
                  className="selected-location-tooltip"
                >
                  {selectedPlace.displayName ||
                    getPlaceName(selectedPlace.properties || {})}
                </Tooltip>
              </Marker>
            )}

          {userLocation && (
            <Marker
              position={[userLocation.lat, userLocation.lng]}
              icon={divIcon({
                className: 'location-pin-icon',
                html: '<div class="location-pin location-pin-user">📍</div>',
                iconSize: [42, 42],
                iconAnchor: [21, 40],
                popupAnchor: [0, -36],
              })}
            >
              <Popup>Your current location</Popup>
            </Marker>
          )}

          <ZoomControl position="bottomright" />
          <MapNavigation />
        </MapContainer>

        {selectedPlace && (
          <div className="selected-place-card">
            <button
              type="button"
              className="selected-close"
              onClick={() => setSelectedPlace(null)}
              aria-label="Close place details"
            >
              ×
            </button>
            <span className="selected-label">SELECTED PLACE</span>
              <strong>{selectedPlace.displayName || getPlaceName(selectedPlace.properties || {})}</strong>
              <span>{selectedPlace.categoryLabel || CATEGORY_NAMES[selectedPlace.properties?.amenity] || selectedPlace.properties?.amenity || 'Mapped place'}</span>
          </div>
        )}

        <div className="map-attribution-note">
          Map data © OpenStreetMap contributors
        </div>
      </section>
    </main>
  );
}

function MapNavigation() {
  const map = useMap();

  useEffect(() => {
    function handleNavigation(event) {
      const { lat, lng } = event.detail;
      map.flyTo([lat, lng], 16, { duration: 1 });
    }

    window.addEventListener('dire-dawa-go-to-place', handleNavigation);
    window.addEventListener('dire-dawa-go-to-location', handleNavigation);

    return () => {
      window.removeEventListener('dire-dawa-go-to-place', handleNavigation);
      window.removeEventListener('dire-dawa-go-to-location', handleNavigation);
    };
  }, [map]);

  return null;
}

export default App;
