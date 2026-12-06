import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents, useMap } from 'react-leaflet';
import StatusBadge from './StatusBadge';

const VIJAYAPURA_CENTER = [16.8375, 75.7165];

const STATUS_COLORS = {
  healthy: { stroke: '#137333', fill: '#1e8e3e' },
  needs_care: { stroke: '#b06000', fill: '#f9ab00' },
  dead: { stroke: '#a50e0e', fill: '#d93025' },
  overdue: { stroke: '#4b5563', fill: '#6b7280' },
};

function MapClickHandler({ onPickLocation }) {
  useMapEvents({
    click(e) {
      if (onPickLocation) {
        onPickLocation({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      }
    },
  });
  return null;
}

function RecenterHelper({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.setView(center, map.getZoom(), { animate: true });
    }
  }, [center?.[0], center?.[1]]);
  return null;
}

function FitBoundsHelper({ trees }) {
  const map = useMap();
  useEffect(() => {
    if (!trees || trees.length === 0) return;
    const bounds = trees.map((t) => [t.latitude, t.longitude]);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: false });
  }, [trees.length]);
  return null;
}

export default function TreeMap({
  trees = [],
  height = 420,
  onSelectTree,
  pickMode = false,
  pickedLocation = null,
  onPickLocation,
  zoom = 13,
}) {
  const initialCenter = pickedLocation
    ? [pickedLocation.lat, pickedLocation.lng]
    : VIJAYAPURA_CENTER;

  return (
    <div style={{ height, width: '100%', position: 'relative' }}>
      <MapContainer
        center={initialCenter}
        zoom={zoom}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {!pickMode && <FitBoundsHelper trees={trees} />}

        {pickMode && <MapClickHandler onPickLocation={onPickLocation} />}
        {pickMode && pickedLocation && (
          <>
            <RecenterHelper center={[pickedLocation.lat, pickedLocation.lng]} />
            <CircleMarker
              center={[pickedLocation.lat, pickedLocation.lng]}
              radius={10}
              pathOptions={{
                color: '#137333',
                fillColor: '#137333',
                fillOpacity: 0.3,
                weight: 2.5,
              }}
            >
              <Popup>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Selected Plantation GPS</div>
                <div className="mono" style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                  {pickedLocation.lat}, {pickedLocation.lng}
                </div>
              </Popup>
            </CircleMarker>
          </>
        )}

        {trees.map((tree) => {
          // Overdue trees are shown in grey on the map
          const colors = tree.is_overdue
            ? STATUS_COLORS.overdue
            : STATUS_COLORS[tree.status] || STATUS_COLORS.healthy;
          return (
            <CircleMarker
              key={tree.id}
              center={[tree.latitude, tree.longitude]}
              radius={7}
              pathOptions={{
                color: '#ffffff',
                weight: 1.5,
                fillColor: colors.fill,
                fillOpacity: 0.92,
              }}
            >
              <Popup>
                <div style={{ minWidth: 190 }}>
                  {tree.photo_url && (
                    <img
                      src={tree.photo_url}
                      alt={tree.tree_code}
                      style={{
                        width: '100%',
                        height: 96,
                        objectFit: 'cover',
                        borderRadius: 8,
                        marginBottom: 8,
                        display: 'block',
                      }}
                    />
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className="mono" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {tree.tree_code}
                    </span>
                    <StatusBadge status={tree.status} isOverdue={tree.is_overdue} />
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14, marginTop: 6 }}>{tree.species}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {tree.zone_name ? `${tree.zone_name} · ` : ''}{tree.site_name}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {tree.organization_name}
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    {tree.latitude}, {tree.longitude}
                  </div>
                  {onSelectTree && (
                    <button
                      type="button"
                      className="btn btn-tonal"
                      style={{ width: '100%', height: 30, fontSize: 12.5, marginTop: 10 }}
                      onClick={() => onSelectTree(tree.id)}
                    >
                      Inspect &amp; Update
                    </button>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
