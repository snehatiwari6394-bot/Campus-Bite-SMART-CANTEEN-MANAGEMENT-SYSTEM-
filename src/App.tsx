import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { LoginPortalPage } from './pages/LoginPortalPage';
import { StaffDashboard } from './pages/StaffDashboard';
import { StudentDashboard } from './pages/StudentDashboard';
import { UserRole } from './types/canteen';

const ZipDownloadPage: React.FC = () => {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [blobUrl, setBlobUrl] = useState<string>('');

  useEffect(() => {
    let url = '';
    fetch('/api/download-project-zip')
      .then((res) => {
        if (!res.ok) throw new Error('Download failed');
        return res.blob();
      })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
        setStatus('ready');
        const link = document.createElement('a');
        link.href = url;
        link.download = 'smart-canteen-management-system.zip';
        document.body.appendChild(link);
        link.click();
        link.remove();
      })
      .catch(() => setStatus('error'));

    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAF5] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-xl border border-stone-200 bg-white p-6 text-center space-y-4">
        <h1 className="text-lg font-bold text-[#14532D]">Project ZIP Download</h1>
        {status === 'loading' && (
          <p className="text-sm text-stone-600">Preparing smart-canteen-management-system.zip...</p>
        )}
        {status === 'ready' && (
          <>
            <p className="text-sm text-stone-600">
              Your download should start automatically. If it did not start, click below:
            </p>
            <a
              href={blobUrl}
              download="smart-canteen-management-system.zip"
              className="inline-block rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#114224]"
            >
              Save smart-canteen-management-system.zip
            </a>
          </>
        )}
        {status === 'error' && (
          <p className="text-sm text-red-600">
            Could not fetch ZIP from the local server. Please use the Download app icon in the top-right AI Studio toolbar.
          </p>
        )}
        <div>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Login Portal</span>
          </a>
        </div>
      </div>
    </div>
  );
};

const ProtectedRoute: React.FC<{ allowedRoles: UserRole[]; children: React.ReactNode }> = ({
  allowedRoles,
  children,
}) => {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    const home =
      user.role === 'STUDENT' ? '/student' : user.role === 'STAFF' ? '/staff' : '/admin';
    return <Navigate to={home} replace />;
  }
  return <>{children}</>;
};

const RootRedirectOrLogin: React.FC = () => {
  const { user } = useAuth();
  if (user) {
    const home =
      user.role === 'STUDENT' ? '/student' : user.role === 'STAFF' ? '/staff' : '/admin';
    return <Navigate to={home} replace />;
  }
  return <LoginPortalPage />;
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirectOrLogin />} />
          <Route path="/zip" element={<ZipDownloadPage />} />
          <Route
            path="/student/*"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/staff/*"
            element={
              <ProtectedRoute allowedRoles={['STAFF']}>
                <StaffDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
