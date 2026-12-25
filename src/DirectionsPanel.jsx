import { useState } from 'react';
import { formatDistance, formatDuration } from './routing.js';

const box = {
  position: 'absolute',
  top: 70,
  left: 14,
  right: 'auto',
  bottom: 'auto',
  zIndex: 1100,
  width: 'min(360px, 34%)',
  maxWidth: 'calc(100% - 28px)',
  boxSizing: 'border-box',
  background: '#ffffff',
  color: '#111827',
  borderRadius: 16,
  boxShadow: '0 5px 24px rgba(0,0,0,0.22)',
  border: '1px solid #e2e8f0',
  padding: '14px',
  maxHeight: 'calc(100% - 88px)',
  overflowY: 'auto',
  fontSize: 14,
};

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 10,
  border: '1px solid #cbd5e1',
  fontSize: 15,
  background: '#fff',
  color: '#111827',
};

const smallBtn = {
  padding: '8px 10px',
  borderRadius: 10,
  border: '1px solid #cbd5e1',
  background: '#f8fafc',
  color: '#111827',
  fontSize: 13,
  cursor: 'pointer',
};

function sameRoutePlace(a, b) {
  if (!a || !b) return false;
  const lat = (Number(a.lat) - Number(b.lat)) * 111320;
  const lng = (Number(a.lng) - Number(b.lng)) * 111320 *
    Math.cos(((Number(a.lat) + Number(b.lat)) / 2) * Math.PI / 180);
  return Math.hypot(lat, lng) <= 3;
}

function PointField({
  label,
  badge,
  point,
  field,
  editing,
  setEditing,
  query,
  setQuery,
  suggestions,
  onChoose,
  onPick,
  picking,
  extra,
  excludePoint,
}) {
  const showing = editing === field;
  const list = showing && query.trim() ? suggestions(query) : [];

  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            background: badge,
            color: '#fff',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            fontSize: 12,
          }}
        >
          {field === 'from' ? 'A' : 'B'}
        </span>
        <input
          style={inputStyle}
          placeholder={label}
          aria-label={label}
          value={showing ? query : point?.label || ''}
          onFocus={() => {
            setEditing(field);
            setQuery('');
          }}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          type="button"
          style={{
            ...smallBtn,
            background: picking ? '#dbeafe' : '#f8fafc',
          }}
          onClick={onPick}
          aria-label={`Pick ${label} on the map`}
          title="Pick on map"
        >
          ⌖
        </button>
        {extra}
      </div>

      {list.length > 0 && (
        <div
          style={{
            marginLeft: 30,
            border: '1px solid #e2e8f0',
            borderRadius: 10,
            marginTop: 4,
            overflow: 'hidden',
          }}
        >
          {list.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={sameRoutePlace(item, excludePoint)}
              onClick={() => {
                if (!sameRoutePlace(item, excludePoint)) onChoose(item);
              }}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '9px 12px',
                background: sameRoutePlace(item, excludePoint) ? '#f1f5f9' : '#fff',
                color: sameRoutePlace(item, excludePoint) ? '#94a3b8' : '#111827',
                border: 'none',
                borderBottom: '1px solid #f1f5f9',
                cursor: sameRoutePlace(item, excludePoint) ? 'not-allowed' : 'pointer',
                fontSize: 14,
              }}
            >
              <strong>{item.label}</strong>
              <span style={{ color: '#64748b' }}> · {item.sub}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DirectionsPanel({
  from,
  to,
  setFrom,
  setTo,
  suggestions,
  routes,
  mode,
  setMode,
  pickTarget,
  setPickTarget,
  onUseLocation,
  onRoute,
  onClear,
  onClose,
  loading,
  error,
}) {
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState('');
  const [showSteps, setShowSteps] = useState(false);
  const [expandedRoute, setExpandedRoute] = useState(null);

  const active = routes?.[mode];
  const collapsed = Boolean(
    active && !active.error && expandedRoute !== routes
  );
  const arrivalTime = active && !active.error &&
    Number.isFinite(active.seconds) && Number.isFinite(routes?.calculatedAt)
    ? new Date(routes.calculatedAt + active.seconds * 1000).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })
    : '—';

  const estimatedSpeed = active && !active.error && active.seconds > 0
    ? ((active.meters / active.seconds) * 3.6).toFixed(1) + ' km/h'
    : '—';


  function choose(field, item) {
    const point = { lat: item.lat, lng: item.lng, label: item.label };
    const otherPoint = field === 'from' ? to : from;
    if (sameRoutePlace(point, otherPoint)) return;
    if (field === 'from') setFrom(point);
    else setTo(point);
    setEditing(null);
    setQuery('');
  }

  function swap() {
    setFrom(to);
    setTo(from);
  }

  if (collapsed && active && !active.error) {
    return (
      <div
        className="directions-panel directions-panel-compact"
        style={{ ...box, width: 'min(360px, calc(100% - 24px))', maxHeight: 'none', overflow: 'visible' }}
        role="dialog"
        aria-label="Directions"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong style={{ fontSize: 15 }}>Route ready</strong>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, overflowWrap: 'anywhere' }}>
              A: {from?.label || 'Start'} → B: {to?.label || 'Destination'}
            </div>
            <div style={{ display: 'flex', gap: 16, marginTop: 9, alignItems: 'center' }}>
              <div>
                <strong style={{ fontSize: 17 }}>{formatDistance(active.meters)}</strong>
                <div style={{ fontSize: 11, color: '#64748b' }}>Distance</div>
              </div>
              <div>
                <strong style={{ fontSize: 17 }}>{formatDuration(active.seconds)}</strong>
                <div style={{ fontSize: 11, color: '#64748b' }}>Estimated time</div>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button type="button" style={smallBtn} onClick={() => setExpandedRoute(routes)}>
              Expand
            </button>
            <button type="button" style={smallBtn} onClick={onClose} aria-label="Close directions">
              ✕
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="directions-panel" style={box} role="dialog" aria-label="Directions">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <strong style={{ fontSize: 16 }}>Directions</strong>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" style={smallBtn} onClick={swap}>
            ⇅ Swap
          </button>
          <button type="button" style={smallBtn} onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      <PointField
        label="Start (A)"
        badge="#16a34a"
        point={from}
        field="from"
        editing={editing}
        setEditing={setEditing}
        query={query}
        setQuery={setQuery}
        suggestions={suggestions}
        onChoose={(item) => choose('from', item)}
        excludePoint={to}
        onPick={() => setPickTarget(pickTarget === 'from' ? null : 'from')}
        picking={pickTarget === 'from'}
        extra={
          <button
            type="button"
            style={smallBtn}
            onClick={onUseLocation}
            aria-label="Use my location"
            title="Use my location"
          >
            ◎
          </button>
        }
      />

      <PointField
        label="Destination (B)"
        badge="#dc2626"
        point={to}
        field="to"
        editing={editing}
        setEditing={setEditing}
        query={query}
        setQuery={setQuery}
        suggestions={suggestions}
        onChoose={(item) => choose('to', item)}
        excludePoint={from}
        onPick={() => setPickTarget(pickTarget === 'to' ? null : 'to')}
        picking={pickTarget === 'to'}
      />

      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        <button
          type="button"
          onClick={onRoute}
          disabled={!from || !to || loading}
          style={{
            flex: 1,
            padding: '12px',
            borderRadius: 12,
            border: 'none',
            background: !from || !to || loading ? '#94a3b8' : '#2563eb',
            color: '#fff',
            fontWeight: 700,
            fontSize: 15,
            cursor: 'pointer',
          }}
        >
          {loading ? 'Working…' : 'Get route'}
        </button>
        <button type="button" style={smallBtn} onClick={onClear}>
          Clear
        </button>
      </div>

      {error && (
        <p style={{ color: '#b91c1c', marginTop: 10 }}>{error}</p>
      )}

      {routes && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {[
              ['car', '🚕 Taxi / car'],
              ['walk', '🚶 Walk'],
              ['bike', '🚲 Bicycle'],
            ].map(([id, title]) => {
              const r = routes[id];
              const selected = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  style={{
                    flex: 1,
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: selected ? '2px solid #2563eb' : '1px solid #cbd5e1',
                    background: selected ? '#eff6ff' : '#fff',
                    color: '#111827',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 13 }}>{title}</div>
                  {r?.error ? (
                    <div style={{ color: '#b91c1c', fontSize: 12 }}>No route</div>
                  ) : (
                    <>
                      <div style={{ fontSize: 18, fontWeight: 700 }}>
                        {formatDuration(r.seconds)}
                      </div>
                      <div style={{ color: '#475569', fontSize: 13 }}>
                        {formatDistance(r.meters)}
                      </div>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {active?.error && (
            <p style={{ color: '#b91c1c', marginTop: 8 }}>{active.error}</p>
          )}

          {active && !active.error && (
            <>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 8,
                margin: '10px 0',
                padding: 12,
                borderRadius: 12,
                background: '#eff6ff',
                border: '1px solid #dbeafe',
              }}>
                <div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>ESTIMATED TIME</div>
                  <strong style={{ fontSize: 20, color: '#1d4ed8' }}>
                    {formatDuration(active.seconds)}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>DISTANCE</div>
                  <strong style={{ fontSize: 20, color: '#1e293b' }}>
                    {formatDistance(active.meters)}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>ARRIVAL ESTIMATE</div>
                  <strong style={{ fontSize: 16 }}>{arrivalTime}</strong>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>AVERAGE SPEED ESTIMATE</div>
                  <strong style={{ fontSize: 16 }}>{estimatedSpeed}</strong>
                </div>
              </div>

              {(active.startOffRoad > 250 || active.endOffRoad > 250) && (
                <p style={{ color: '#92400e', marginTop: 8, fontSize: 13 }}>
                  One point is far from a mapped road (start{' '}
                  {Math.round(active.startOffRoad)} m, end{' '}
                  {Math.round(active.endOffRoad)} m). Check the pin.
                </p>
              )}

              <button
                type="button"
                style={{ ...smallBtn, marginTop: 10 }}
                onClick={() => setShowSteps((open) => !open)}
              >
                {showSteps ? 'Hide steps' : 'Show steps'}
              </button>

              {showSteps && (
                <ol style={{ paddingLeft: 20, margin: '10px 0 0' }}>
                  {active.steps.map((step, i) => (
                    <li key={i} style={{ marginBottom: 6 }}>
                      {step.text}
                      {step.meters > 0 && (
                        <span style={{ color: '#64748b' }}>
                          {' '}· {formatDistance(step.meters)}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              )}

              <p style={{ color: '#64748b', fontSize: 12, marginTop: 10 }}>
                Times are estimates from road type, without live traffic.
                Routes use OpenStreetMap roads.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
