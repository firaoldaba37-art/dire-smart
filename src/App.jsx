import { useState } from 'react';
import { MapContainer, TileLayer, ZoomControl } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import './App.css';

const DIRE_DAWA = [9.5913, 41.8566];

const MAP_LAYERS = {
  street: {
    name: 'Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  },
  satellite: {
    name: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Sources: <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics, and the GIS User Community',
  },
};

function App() {
  const [layer, setLayer] = useState('street');
  const currentLayer = MAP_LAYERS[layer];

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
            Discover places, services and local information around the city.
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
          <span className="map-toolbar-note">Map data loads from live providers</span>
        </div>

        <MapContainer
          center={DIRE_DAWA}
          zoom={13}
          minZoom={3}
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
          <ZoomControl position="bottomright" />
        </MapContainer>

        <div className="map-footer">
          <span>Map view · {currentLayer.name}</span>
          <span>Approximate city reference point</span>
        </div>
      </section>

      <section className="welcome-panel">
        <div className="welcome-icon">⌖</div>
        <div>
          <h2>Your city, your local map.</h2>
          <p>
            We're building a community-powered directory of places and services
            in Dire Dawa. Place suggestions, photos and service reviews are
            planned for the next development milestones.
          </p>
        </div>
      </section>

      <footer className="app-footer">
        <span>Dire Dawa Local · Early development version</span>
        <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">
          Report a map issue
        </a>
      </footer>
    </main>
  );
}

export default App;
