import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { PublicSite, type PublicOverviewData } from './components/PublicSite.tsx';
import { WorkspaceShell } from './components/WorkspaceShell.tsx';
import { OfflineIndicator } from './components/PWAInstallAndStatus.tsx';
import {
  apiRequest,
  setAuthSession,
  type CMCUser,
} from './lib/api.ts';
import {
  DEFAULT_SITE_SLUG,
  getActiveSiteBranding,
  parsePageFromLocation,
  setActiveSiteBranding,
  type PublicPageId,
} from './lib/cmcData.ts';

// Register PWA Service Worker
if (typeof window !== 'undefined') {
  registerSW({ immediate: true });
}

export default function App() {
  const [page, setPage] = useState<PublicPageId>(parsePageFromLocation);
  const [user, setUser] = useState<CMCUser | null>(null);
  const [viewMode, setViewMode] = useState<'public' | 'workspace'>('public');
  const [overview, setOverview] = useState<PublicOverviewData | null>(null);
  const [bootstrapStatus, setBootstrapStatus] = useState<{
    hasDirectionAdmin: boolean;
    passcodeConfigured: boolean;
  } | null>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const [ov, bs] = await Promise.all([
        apiRequest<PublicOverviewData>('/api/public/overview'),
        apiRequest<{ hasDirectionAdmin: boolean; passcodeConfigured: boolean }>('/api/auth/bootstrap-status'),
      ]);
      if (ov.siteSettings) {
        setActiveSiteBranding(ov.siteSettings);
      }
      setOverview(ov);
      setBootstrapStatus(bs);
    } catch {
      // Keep UI resilient even in offline fallback
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  const handleNavigate = (nextPage: PublicPageId) => {
    setPage(nextPage);
    if (typeof window !== 'undefined') {
      const slug = getActiveSiteBranding().site_slug || DEFAULT_SITE_SLUG;
      const targetPath = nextPage === 'accueil' ? `/${slug}` : `/${slug}/${nextPage}`;
      window.history.replaceState({}, '', targetPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAuthSuccess = (token: string, authedUser: CMCUser) => {
    setAuthSession(token);
    setUser(authedUser);
    setViewMode('workspace');
  };

  const handleLogout = () => {
    setAuthSession(null);
    setUser(null);
    setViewMode('public');
    handleNavigate('accueil');
  };

  return (
    <>
      {viewMode === 'workspace' && user ? (
        <WorkspaceShell
          user={user}
          overview={overview}
          onUserUpdated={setUser}
          onLogout={handleLogout}
          onBackToSite={() => setViewMode('public')}
          onRefreshPublic={loadPublicData}
        />
      ) : (
        <PublicSite
          page={page}
          onNavigate={handleNavigate}
          overview={overview}
          bootstrapStatus={bootstrapStatus}
          currentUser={user}
          onAuthSuccess={handleAuthSuccess}
          onEnterWorkspace={() => setViewMode('workspace')}
          onRefreshPublic={loadPublicData}
        />
      )}
      <OfflineIndicator />
    </>
  );
}
