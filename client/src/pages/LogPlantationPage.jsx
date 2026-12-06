import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import exifr from 'exifr';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import TreeMap from '../components/TreeMap';
import AuthPage from './AuthPage';

const SUGGESTED_SPECIES = [
  'Neem',
  'Peepal',
  'Banyan',
  'Pongamia',
  'Jamun',
  'Tamarind',
  'Mango',
  'Ashoka',
  'Rain Tree',
  'Gulmohar',
  'Arjun',
  'Custard Apple',
];

export default function LogPlantationPage() {
  const { org, loading } = useAuth();
  const fileInputRef = useRef(null);

  const [driveTitle, setDriveTitle] = useState('');
  const [siteName, setSiteName] = useState('');
  const [plantedDate, setPlantedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [species, setSpecies] = useState('Neem');
  const [status, setStatus] = useState('healthy');
  const [latitude, setLatitude] = useState(16.8478);
  const [longitude, setLongitude] = useState(75.7181);
  const [notes, setNotes] = useState('');
  const [zones, setZones] = useState([]);
  const [zoneId, setZoneId] = useState('');

  useEffect(() => {
    if (!org) return;
    apiRequest(`/zones?org_id=${org.id}`)
      .then((res) => {
        const list = res.zones || [];
        setZones(list);
        if (list.length > 0 && !zoneId) setZoneId(String(list[0].id));
      })
      .catch(() => {});
  }, [org]);

  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [gpsSource, setGpsSource] = useState(''); // 'exif' | 'none' | 'device' | 'map'

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdTree, setCreatedTree] = useState(null);
  const [locating, setLocating] = useState(false);

  async function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setPhotoFile(file);

    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoPreview(URL.createObjectURL(file));

    try {
      const gps = await exifr.gps(file);
      if (gps && typeof gps.latitude === 'number' && typeof gps.longitude === 'number') {
        setLatitude(Number(gps.latitude.toFixed(6)));
        setLongitude(Number(gps.longitude.toFixed(6)));
        setGpsSource('exif');
      } else {
        setGpsSource('none');
      }
    } catch {
      setGpsSource('none');
    }
  }

  function handleUseGPS() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setGpsSource('device');
        setLocating(false);
      },
      () => {
        setError('Could not retrieve GPS location. Click anywhere on the map or enter coordinates manually.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!photoFile) {
      setError('Please attach a GPS photo of the tree.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('photo', photoFile);
      formData.append('drive_title', driveTitle);
      formData.append('site_name', siteName);
      formData.append('planted_date', plantedDate);
      formData.append('species', species);
      formData.append('status', status);
      formData.append('latitude', String(latitude));
      formData.append('longitude', String(longitude));
      formData.append('notes', notes);
      if (zoneId) formData.append('zone_id', zoneId);

      const res = await apiRequest('/trees', {
        method: 'POST',
        body: formData,
      });
      setCreatedTree(res.tree);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleLogNext() {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setCreatedTree(null);
    setPhotoFile(null);
    setPhotoPreview('');
    setGpsSource('');
    setNotes('');
    setStatus('healthy');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  if (loading) {
    return null;
  }

  if (!org) {
    return <AuthPage />;
  }

  if (createdTree) {
    return (
      <div className="card" style={{ maxWidth: 640, margin: '0 auto', overflow: 'hidden' }}>
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="check_circle" filled size={22} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 className="card-title">Tree Registered Successfully</h2>
              <p className="card-subtitle">Unique Tree ID assigned for {org.name}</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleLogNext}>
            <Icon name="add_a_photo" size={18} />
            <span>Log Next Tree</span>
          </button>
        </div>

        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '160px 1fr',
              gap: 18,
              alignItems: 'center',
              padding: 16,
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <img
              src={createdTree.photo_url}
              alt={`${createdTree.species} (${createdTree.tree_code})`}
              style={{
                width: 160,
                height: 120,
                objectFit: 'cover',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-default)',
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="mono" style={{ fontSize: 16, fontWeight: 600, color: 'var(--accent)' }}>
                  {createdTree.tree_code}
                </span>
                <StatusBadge status={createdTree.status} />
              </div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{createdTree.species}</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {createdTree.drive_title} · {createdTree.site_name}
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                GPS: {createdTree.latitude}, {createdTree.longitude}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <Link to="/trees" className="btn btn-outlined">
              <Icon name="park" size={18} />
              <span>Open Tree Registry</span>
            </Link>
            <Link to="/map" className="btn btn-outlined">
              <Icon name="map" size={18} />
              <span>View on Map</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="dashboard-grid">
      {/* Left Column: Photo + Tree Details */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">1. Tree GPS Photo</h2>
              <p className="card-subtitle">
                Attach a photo of this individual tree — GPS coordinates are read automatically if present
              </p>
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {error && (
              <div className="alert alert-error">
                <Icon name="error_outline" size={18} />
                <span>{error}</span>
              </div>
            )}

            <input
              ref={fileInputRef}
              id="tree-photo-input"
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handlePhotoChange}
            />

            {photoPreview ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ position: 'relative', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-default)' }}>
                  <img
                    src={photoPreview}
                    alt="Selected tree preview"
                    style={{ width: '100%', maxHeight: 240, objectFit: 'cover', display: 'block' }}
                  />
                  <button
                    type="button"
                    className="btn btn-outlined"
                    style={{
                      position: 'absolute',
                      right: 12,
                      bottom: 12,
                      height: 32,
                      fontSize: 12.5,
                      background: 'rgba(255,255,255,0.95)',
                    }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Icon name="photo_camera" size={16} />
                    <span>Change Photo</span>
                  </button>
                </div>

                {gpsSource === 'exif' && (
                  <div className="alert alert-success">
                    <Icon name="gps_fixed" size={18} />
                    <span>
                      GPS coordinates extracted from photo: <strong className="mono">{latitude}, {longitude}</strong>
                    </span>
                  </div>
                )}

                {gpsSource === 'none' && (
                  <div className="alert alert-info">
                    <Icon name="info" size={18} />
                    <span>No GPS metadata found in photo. Pin the tree&apos;s location on the map or click &ldquo;Use My GPS&rdquo;.</span>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="photo-dropzone"
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="feature-icon" style={{ width: 44, height: 44 }}>
                  <Icon name="add_a_photo" size={22} />
                </div>
                <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>
                  Click to attach tree photo
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Supports JPG, PNG, WebP, HEIC (max 10 MB) · Auto-reads GPS location
                </div>
              </button>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">2. Tree Variety, Status &amp; Site</h2>
              <p className="card-subtitle">Logging as {org.name} · Assigns 1 Unique Tree ID</p>
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <datalist id="species-suggestions">
              {SUGGESTED_SPECIES.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="tree-species">Tree Variety / Species</label>
                <input
                  id="tree-species"
                  list="species-suggestions"
                  className="input"
                  required
                  placeholder="e.g., Neem, Peepal, Jamun"
                  value={species}
                  onChange={(e) => setSpecies(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="tree-status">Initial Tree Status</label>
                <select
                  id="tree-status"
                  className="select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="healthy">Healthy — Growing normally</option>
                  <option value="needs_care">Needs Care — Watering / guard needed</option>
                  <option value="dead">Dead — Did not survive</option>
                </select>
              </div>
            </div>

            {zones.length > 0 && (
              <div className="field">
                <label htmlFor="tree-zone">Campus / Organization Zone</label>
                <select
                  id="tree-zone"
                  className="select"
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.area_sqm} m²)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <label htmlFor="drive-title">Plantation Drive / Event Name</label>
              <input
                id="drive-title"
                className="input"
                required
                placeholder="e.g., BLDEA Campus Plantation"
                value={driveTitle}
                onChange={(e) => setDriveTitle(e.target.value)}
              />
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="site-name">Site / Location Name</label>
                <input
                  id="site-name"
                  className="input"
                  required
                  placeholder="e.g., North Gate Road"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="planted-date">Planted Date</label>
                <input
                  id="planted-date"
                  type="date"
                  className="input"
                  required
                  value={plantedDate}
                  onChange={(e) => setPlantedDate(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="tree-notes">Notes (Optional)</label>
              <textarea
                id="tree-notes"
                className="textarea"
                placeholder="Sapling condition, watering, or tree guard notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Icon name="forest" size={18} />
                <span>{submitting ? 'Saving Tree...' : 'Register Individual Tree'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: GPS Location Pin */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">3. Tree GPS Location</h2>
            <p className="card-subtitle">Auto-filled from photo or click the map to pin exact coordinates</p>
          </div>
          <button
            type="button"
            className="btn btn-outlined"
            style={{ height: 32, fontSize: 12.5 }}
            onClick={handleUseGPS}
            disabled={locating}
          >
            <Icon name="my_location" size={16} />
            <span>{locating ? 'Locating...' : 'Use My GPS'}</span>
          </button>
        </div>

        <TreeMap
          pickMode={true}
          pickedLocation={{ lat: Number(latitude) || 16.8478, lng: Number(longitude) || 75.7181 }}
          onPickLocation={({ lat, lng }) => {
            setLatitude(lat);
            setLongitude(lng);
            setGpsSource('map');
          }}
          height={360}
          zoom={15}
        />

        <div className="card-body">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="gps-lat">Latitude</label>
              <input
                id="gps-lat"
                type="number"
                step="0.000001"
                className="input mono"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="gps-lng">Longitude</label>
              <input
                id="gps-lng"
                type="number"
                step="0.000001"
                className="input mono"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
