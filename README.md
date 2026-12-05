# VrukshSankalp — Community Tree Plantation & Green Cover Monitoring Portal

**VTU 3rd Semester CSE Community Project (Project #32)**  
**Institution:** BLDEA's V. P. Dr. P. G. Halakatti College of Engineering & Technology, Vijayapura  
**UN SDGs:** SDG 13 (Climate Action) & SDG 15 (Life on Land)

## Features
- **Overview Dashboard & Live Green Cover Map:** Track total trees planted, live survival percentage, active communities, and species breakdown on an interactive GPS map.
- **Organization Registration & Sign-In:** College clubs, NGOs, and civic groups register and manage their own plantation drives.
- **GPS-Tagged Plantation Logging:** Pin plantation locations on the map (or use browser GPS), enter species & counts, and automatically generate a **Unique Tree ID** (`VS-2026-0001`, `VS-2026-0002`, ...) for every sapling.
- **Unique Tree Registry & Status Lifecycle:** Search and filter every individual tree, inspect its GPS coordinates and status history, and update its health status (`Healthy`, `Needs Care`, `Dead`) with inspection notes.

## Tech Stack
- **Frontend:** React 18, Vite, React Router, Leaflet / React-Leaflet, Google Material Symbols
- **Backend:** Node.js, Express, JWT Authentication, SQLite (`node:sqlite`)

## Running Locally
1. **Start the Backend API (port 4000):**
   ```bash
   npm run dev:server
   ```
2. **Start the Frontend App (port 5173):**
   ```bash
   npm run dev:client
   ```
3. Open `http://localhost:5173` in your browser.

### Demo Organization Account
- **Email:** `nss@bldea.edu.in`
- **Password:** `password123`
