import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import './db.js';
import authRoutes from './routes/auth.js';
import driveRoutes from './routes/drives.js';
import treeRoutes from './routes/trees.js';
import orgRoutes from './routes/orgs.js';
import statsRoutes from './routes/stats.js';
import zoneRoutes from './routes/zones.js';
import caretakerRoutes from './routes/caretakers.js';
import updateRoutes from './routes/updates.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'VrukshSankalp API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/drives', driveRoutes);
app.use('/api/trees', treeRoutes);
app.use('/api/organizations', orgRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/zones', zoneRoutes);
app.use('/api/caretakers', caretakerRoutes);
app.use('/api/updates', updateRoutes);

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`VrukshSankalp API running on http://localhost:${PORT}`);
});
