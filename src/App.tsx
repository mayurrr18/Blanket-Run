/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ToastViewport } from './components/ui/Primitives';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConcurrencyLabPage } from './pages/ConcurrencyLabPage';
import { DeliveriesPage } from './pages/DeliveriesPage';
import { DonationsPage } from './pages/DonationsPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { NetworkMapPage } from './pages/NetworkMapPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { RequestsPage } from './pages/RequestsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SurgePlannerPage } from './pages/SurgePlannerPage';
import { VolunteersPage } from './pages/VolunteersPage';

function AppRoutes() {
  const { user, toasts, dismissToast } = useAuth();

  return (
    <>
      {!user ? (
        <LoginPage />
      ) : (
        <AppShell>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/donations" element={<DonationsPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/requests" element={<RequestsPage />} />
            <Route path="/network" element={<NetworkMapPage />} />
            <Route path="/deliveries" element={<DeliveriesPage />} />
            <Route path="/volunteers" element={<VolunteersPage />} />
            <Route path="/concurrency" element={<ConcurrencyLabPage />} />
            <Route path="/surge" element={<SurgePlannerPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      )}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
