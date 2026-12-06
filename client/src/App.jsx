import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import PublicLayout from './components/PublicLayout';
import LandingPage from './pages/LandingPage';
import OverviewPage from './pages/OverviewPage';
import MapPage from './pages/MapPage';
import TreesPage from './pages/TreesPage';
import LogPlantationPage from './pages/LogPlantationPage';
import OrganizationsPage from './pages/OrganizationsPage';
import AuthPage from './pages/AuthPage';
import CaretakerPage from './pages/CaretakerPage';
import ZonesPage from './pages/ZonesPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <PublicLayout>
                <LandingPage />
              </PublicLayout>
            }
          />
          <Route
            path="/dashboard"
            element={
              <Layout>
                <OverviewPage />
              </Layout>
            }
          />
          <Route
            path="/map"
            element={
              <Layout>
                <MapPage />
              </Layout>
            }
          />
          <Route
            path="/trees"
            element={
              <Layout>
                <TreesPage />
              </Layout>
            }
          />
          <Route
            path="/zones"
            element={
              <Layout>
                <ZonesPage />
              </Layout>
            }
          />
          <Route
            path="/caretaker"
            element={
              <Layout>
                <CaretakerPage />
              </Layout>
            }
          />
          <Route
            path="/log"
            element={
              <PublicLayout>
                <LogPlantationPage />
              </PublicLayout>
            }
          />
          <Route
            path="/organizations"
            element={
              <PublicLayout>
                <OrganizationsPage />
              </PublicLayout>
            }
          />
          <Route
            path="/auth"
            element={
              <PublicLayout>
                <AuthPage />
              </PublicLayout>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
