import { useEffect, useState } from 'react';
import L from 'leaflet';

import {
  MapContainer,
  TileLayer,
  ZoomControl,
  GeoJSON,
  CircleMarker,
  Popup,
  useMap,
} from 'react-leaflet';

import 'leaflet/dist/leaflet.css';
import './App.css';

const DIRE_DAWA = [9.5913, 41.8566];

const MAP_LAYERS = {
  street: {
    name: 'Street',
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

function getGroup(category) {
  if (['hospital', 'pharmacy'].includes(category)) {
    return 'healthcare';
  }

  if (['school', 'college', 'university'].includes(category)) {
    return 'education';
  }

  return 'other';
}

function BoundaryLayer({ data }) {
  const map = useMap();

  useEffect(() => {
    if (!data) return;

    const bounds = L.geoJSON(data).getBounds();

    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [20, 20],
        maxZoom: 12,
      });
    }
  }, [data, map]);

  return (
    <GeoJSON
      data={data}
      style={{
        color: '#f0a43a',
        weight: 3,
        opacity: 0.95,
        fillColor: '#f0a43a',
        fillOpacity: 0.06,
      }}
    />
  );
}

function PlaceMarkers({ places, filter }) {
  const visiblePlaces = places.filter(place => {
    const group = getGroup(place.properties.amenity);
    return filter === 'all' || group === filter;
  });

  return (
    <>
      {visiblePlaces.map(place => {
        const p = place.properties;
        const group = getGroup(p.amenity);
        const color = group === 'healthcare' ? '#15966b' : '#2878d0';

        const osmUrl =
          `https://www.openstreetmap.org/${p.osm_type}/${p.osm_id}`;

        return (
          <CircleMarker
            key={`${p.osm_type}-${p.osm_id}`}
            center={[
              place.geometry.coordinates[1],
              place.geometry.coordinates[0],
            ]}
            radius={8}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: color,
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="place-popup">
                <strong>{p.name}</strong>
                <span>
                  {CATEGORY_NAMES[p.amenity] || p.amenity || 'Other place'}
                </span>
                <small>Mapped in OpenStreetMap</small>
                <a href={osmUrl} target="_blank" rel="noreferrer">
                  View OSM record
                </a>
              </div>
            </Popup>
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

  const currentLayer = MAP_LAYERS[layer];

  useEffect(() => {
    async function loadMapData() {
      try {
        const [boundaryResponse, placesResponse] = await Promise.all([
          fetch('/data/dire-dawa-administration.geojson'),
          fetch('/data/dire-dawa-education-health.geojson'),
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

  const counts = {
    all: places.length,
    education: places.filter(
      p => getGroup(p.properties.amenity) === 'education'
    ).length,
    healthcare: places.filter(
      p => getGroup(p.properties.amenity) === 'healthcare'
    ).length,
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Dire Dawa Local home">
          <span className="brand-mark">D</span>
          <span>
            <strong>Dire Dawa</strong>
            <small>LOCAL INTELLIGENCE MAP</small>
          </span>
        </a>

        <div className="topbar-status">
          <span className="status-dot" />
          Community map
        </div>
      </header>

      <section className="map-heading">
        <div>
          <p className="eyebrow">EASTERN ETHIOPIA</p>
          <h1>Explore Dire Dawa</h1>
          <p className="subtitle">
            Discover mapped places, services and local information
            across the administration.
          </p>
        </div>

        <div className="map-label">
          <span className="map-label-dot" />
          Dire Dawa, Ethiopia
        </div>
      </section>

      <section className="map-section" aria-label="Interactive map of Dire Dawa">
        <div className="map-toolbar">
          <div className="layer-switch" aria-label="Map layer">
            <button
              className={layer === 'street' ? 'layer-button active' : 'layer-button'}
              onClick={() => setLayer('street')}
              type="button"
            >
              <span>▤</span> Street
            </button>

            <button
              className={layer === 'satellite' ? 'layer-button active' : 'layer-button'}
              onClick={() => setLayer('satellite')}
              type="button"
            >
              <span>▧</span> Satellite
            </button>
          </div>

          <span className="map-toolbar-note">
            {loading ? 'Loading map data...' : `${places.length} mapped places`}
          </span>
        </div>

        <div className="map-filters">
          <span className="filter-heading">SHOW PLACES</span>

          <button
            type="button"
            className={`filter-button ${filter === 'all' ? 'selected' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({counts.all})
          </button>

          <button
            type="button"
            className={`filter-button ${filter === 'education' ? 'selected' : ''}`}
            onClick={() => setFilter('education')}
          >
            <span className="legend-dot education-dot" />
            Education ({counts.education})
          </button>

          <button
            type="button"
            className={`filter-button ${filter === 'healthcare' ? 'selected' : ''}`}
            onClick={() => setFilter('healthcare')}
          >
            <span className="legend-dot healthcare-dot" />
            Healthcare ({counts.healthcare})
          </button>
        </div>

        {dataError && (
          <div className="map-error">
            Map data could not be loaded: {dataError}
          </div>
        )}

        <MapContainer
          center={DIRE_DAWA}
          zoom={10}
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

          <PlaceMarkers places={places} filter={filter} />

          <ZoomControl position="bottomright" />
        </MapContainer>

        <div className="map-footer">
          <span>Map view · {currentLayer.name}</span>
          <span>Orange line · Administration boundary</span>
        </div>
      </section>

      <section className="data-information">
        <div className="data-information-heading">
          <span className="legend-dot education-dot" />
          Education
          <span className="legend-dot healthcare-dot" />
          Healthcare
        </div>

        <p>
          Place locations are currently sourced from OpenStreetMap.
          They are mapped records and have not yet been independently
          verified by the community.
        </p>

        <p>
          Boundary source: OCHA/HDX Ethiopia Administrative Boundaries,
          version 04 (2025).
        </p>
      </section>

      <section className="welcome-panel">
        <div className="welcome-icon">⌖</div>
        <div>
          <h2>Your city, your local map.</h2>
          <p>
            We're building a community-powered directory of places and
            services across Dire Dawa. Place suggestions, photos,
            verification and service reviews are planned for future
            development.
          </p>
        </div>
      </section>

      <footer className="app-footer">
        <span>
          Dire Dawa Local · Early development version · © OpenStreetMap contributors
        </span>

        <a
          href="https://www.openstreetmap.org/fixthemap"
          target="_blank"
          rel="noreferrer"
        >
          Report a map issue
        </a>
      </footer>
    </main>
  );
}

export default App;
