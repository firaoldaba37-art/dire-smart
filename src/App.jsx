import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  ZoomControl,
  GeoJSON,
  CircleMarker,
  Popup,
  Tooltip,
  useMap,
} from 'react-leaflet';

import 'leaflet/dist/leaflet.css';
import './App.css';

const DIRE_DAWA = [9.5913, 41.8566];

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

function getGroup(category) {
  if (['hospital', 'pharmacy'].includes(category)) return 'healthcare';
  if (['school', 'college', 'university'].includes(category)) return 'education';
  return 'other';
}

function BoundaryLayer({ data }) {
  const map = useMap();

  useEffect(() => {
    if (!data) return;

    const bounds = L.geoJSON(data).getBounds();

    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [30, 30],
        maxZoom: 12,
      });
    }
  }, [data, map]);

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

function PlaceMarkers({ places, filter, onSelect, selectedPlace }) {
  const visiblePlaces = places.filter((place) => {
    const group = getGroup(place.properties.amenity);
    return filter === 'all' || group === filter;
  });

  return (
    <>
      {visiblePlaces.map((place) => {
        const p = place.properties;
        const group = getGroup(p.amenity);
        const color = group === 'healthcare' ? '#15966b' : '#2878d0';
        const isSelected =
          selectedPlace &&
          selectedPlace.properties.osm_type === p.osm_type &&
          selectedPlace.properties.osm_id === p.osm_id;

        const placeName = getPlaceName(p);
        const osmUrl =
          `https://www.openstreetmap.org/${p.osm_type}/${p.osm_id}`;

        return (
          <CircleMarker
            key={`${p.osm_type}-${p.osm_id}`}
            center={[
              place.geometry.coordinates[1],
              place.geometry.coordinates[0],
            ]}
            radius={7}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: color,
              fillOpacity: 0.95,
            }}
            eventHandlers={{
              click: () => onSelect(place),
            }}
          >
            <Popup>
              <div className="place-popup">
                <strong>{placeName}</strong>
                <span>
                  {CATEGORY_NAMES[p.amenity] || p.amenity || 'Other place'}
                </span>
                <small>Mapped in OpenStreetMap</small>
                <a href={osmUrl} target="_blank" rel="noreferrer">
                  View OSM record
                </a>
              </div>
            </Popup>

            {isSelected && (
              <Tooltip
                permanent
                direction="top"
                offset={[0, -9]}
                className="place-name-tooltip"
              >
                {placeName}
              </Tooltip>
            )}
          </CircleMarker>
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
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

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
    return places.filter((place) => {
      const p = place.properties;
      const group = getGroup(p.amenity);
      const matchesFilter = filter === 'all' || group === filter;

      const searchText = [
        ...Object.entries(p)
          .filter(([key]) => key === 'name' || key.startsWith('name:'))
          .map(([, value]) => value),
        p.amenity,
        p.healthcare,
        CATEGORY_NAMES[p.amenity],
      ].filter(Boolean).join(' ').toLowerCase();

      return matchesFilter && searchText.includes(search.toLowerCase());
    });
  }, [places, filter, search]);

  function selectPlace(place) {
    setSelectedPlace(place);
  }

  function goToPlace(place) {
    const coordinates = place.geometry.coordinates;
    window.dispatchEvent(
      new CustomEvent('dire-dawa-go-to-place', {
        detail: {
          lat: coordinates[1],
          lng: coordinates[0],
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
              <strong>Dire Dawa</strong>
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
          <div className="search-box">
            <span className="search-symbol">⌕</span>
            <input
              type="search"
              placeholder="Search places in Dire Dawa"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search places"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>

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

          <div className="sidebar-section results-section">
            <div className="section-title">
              <h2>{search ? 'Search results' : 'Mapped places'}</h2>
              <span>{visiblePlaces.length} results</span>
            </div>

            {loading && <p className="empty-message">Loading places...</p>}

            {!loading && visiblePlaces.length === 0 && (
              <p className="empty-message">No matching places found.</p>
            )}

            {visiblePlaces.slice(0, 100).map((place) => {
              const p = place.properties;
              const group = getGroup(p.amenity);

              return (
                <button
                  type="button"
                  className={`place-result ${selectedPlace === place ? 'place-selected' : ''}`}
                  key={`${p.osm_type}-${p.osm_id}`}
                  onClick={() => goToPlace(place)}
                >
                  <span className={`result-dot ${group}`} />
                  <span className="result-text">
                    <strong>{getPlaceName(p)}</strong>
                    <small>
                      {CATEGORY_NAMES[p.amenity] || p.amenity || 'Mapped place'}
                    </small>
                  </span>
                  <span className="result-arrow">›</span>
                </button>
              );
            })}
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

        {dataError && (
          <div className="map-error">
            Map data could not be loaded: {dataError}
          </div>
        )}

        <MapContainer
          center={DIRE_DAWA}
          zoom={11}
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

          <PlaceMarkers
            places={places}
            filter={filter}
            onSelect={selectPlace}
            selectedPlace={selectedPlace}
          />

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
            <strong>{getPlaceName(selectedPlace.properties)}</strong>
            <span>
              {CATEGORY_NAMES[selectedPlace.properties.amenity] ||
                selectedPlace.properties.amenity ||
                'Mapped place'}
            </span>
            <a
              href={`https://www.openstreetmap.org/${selectedPlace.properties.osm_type}/${selectedPlace.properties.osm_id}`}
              target="_blank"
              rel="noreferrer"
            >
              View OpenStreetMap record
            </a>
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

    return () => {
      window.removeEventListener('dire-dawa-go-to-place', handleNavigation);
    };
  }, [map]);

  return null;
}

export default App;
