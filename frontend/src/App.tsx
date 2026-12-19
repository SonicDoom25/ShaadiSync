import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './hooks/useAuthWedding';
import { AuthPage } from './pages/AuthPage';
import { CreateWeddingPage } from './pages/CreateWeddingPage';
import { GuestWebsitePage } from './pages/GuestWebsitePage';
import { PlannerStudioPage } from './pages/PlannerStudioPage';

const RequirePlannerAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loadingAuth } = useApp();
  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#FBF8F1] flex items-center justify-center text-sm text-[#51474A]">
        Loading ShaadiSync Studio...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          {/* Main Page: Guest Login & Invitation Portal */}
          <Route path="/" element={<GuestWebsitePage />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/planner/login" element={<AuthPage />} />

          {/* Guest Invitation & Seat Lookup Routes */}
          <Route path="/guest" element={<GuestWebsitePage />} />
          <Route path="/guest/rsvp" element={<GuestWebsitePage />} />
          <Route path="/guest/find-seat" element={<GuestWebsitePage />} />
          <Route path="/guest/venue-map" element={<GuestWebsitePage />} />

          {/* Website 2: Mobile-First Section-Based Wedding Planner Studio */}
          <Route
            path="/weddings/new"
            element={
              <RequirePlannerAuth>
                <CreateWeddingPage />
              </RequirePlannerAuth>
            }
          />
          <Route
            path="/planner"
            element={
              <RequirePlannerAuth>
                <PlannerStudioPage />
              </RequirePlannerAuth>
            }
          />
          <Route
            path="/planner/*"
            element={
              <RequirePlannerAuth>
                <PlannerStudioPage />
              </RequirePlannerAuth>
            }
          />

          {/* Redirect legacy routes to the new Planner Studio sections */}
          <Route path="/dashboard" element={<Navigate to="/planner" replace />} />
          <Route path="/guests" element={<Navigate to="/planner/guests" replace />} />
          <Route path="/venue" element={<Navigate to="/planner/venue" replace />} />
          <Route path="/rsvp" element={<Navigate to="/planner/rsvp" replace />} />
          <Route path="/reports" element={<Navigate to="/planner/final-plan" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
