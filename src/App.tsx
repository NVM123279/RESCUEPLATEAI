import { useCallback, useEffect, useState } from 'react';
import {
  fetchAdminOverview,
  fetchCurrentSession,
  fetchDonations,
  fetchMatches,
  fetchMetrics,
  fetchMissions,
  fetchNgoRequests,
  fetchNotifications,
  getStoredToken,
  setStoredToken,
  type AdminOverviewResponse,
  type AuthSessionResponse,
} from './api';
import { AuthOnboardingModal } from './components/AuthOnboardingModal';
import { JourneyModal } from './components/JourneyModal';
import { PortalShell } from './components/PortalShell';
import { PublicHomepage } from './components/PublicHomepage';
import { AdminPortal } from './components/portals/AdminPortal';
import { DonorPortal } from './components/portals/DonorPortal';
import { NgoPortal } from './components/portals/NgoPortal';
import { VolunteerPortal } from './components/portals/VolunteerPortal';
import type {
  AppNotification,
  DonationMatch,
  DonationRecord,
  NgoFoodRequest,
  OrganizationProfile,
  PlatformMetrics,
  RescueMission,
  SafeUser,
  UserRole,
} from './types';

export default function App() {
  const [view, setView] = useState<'public' | 'portal'>('public');
  const [user, setUser] = useState<SafeUser | null>(null);
  const [organization, setOrganization] = useState<OrganizationProfile | null>(null);

  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [matches, setMatches] = useState<DonationMatch[]>([]);
  const [missions, setMissions] = useState<RescueMission[]>([]);
  const [ngoRequests, setNgoRequests] = useState<NgoFoodRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverviewResponse | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'admin'>('login');
  const [authRole, setAuthRole] = useState<Exclude<UserRole, 'admin'>>('donor');
  const [journeyOpen, setJourneyOpen] = useState(false);

  const refreshPublicMetrics = useCallback(async () => {
    try {
      const m = await fetchMetrics();
      setMetrics(m);
    } catch {
      // keep public homepage resilient if API is momentarily unreachable
    }
  }, []);

  const refreshPortalData = useCallback(async (activeUser: SafeUser) => {
    if (!getStoredToken() || !activeUser) return;
    try {
      const [m, notifs] = await Promise.all([fetchMetrics(), fetchNotifications()]);
      setMetrics(m);
      setNotifications(notifs);

      if (activeUser.role === 'admin') {
        const ov = await fetchAdminOverview();
        setAdminOverview(ov);
      } else if (activeUser.role === 'donor') {
        const [dons, mats, mis] = await Promise.all([
          fetchDonations(),
          fetchMatches(),
          fetchMissions(),
        ]);
        setDonations(dons);
        setMatches(mats);
        setMissions(mis);
      } else if (activeUser.role === 'ngo') {
        const [dons, mats, mis, reqs, me] = await Promise.all([
          fetchDonations(),
          fetchMatches(),
          fetchMissions(),
          fetchNgoRequests(),
          fetchCurrentSession(),
        ]);
        setDonations(dons);
        setMatches(mats);
        setMissions(mis);
        setNgoRequests(reqs);
        setOrganization(me.organization);
      } else if (activeUser.role === 'volunteer') {
        const [mis, me] = await Promise.all([fetchMissions(), fetchCurrentSession()]);
        setMissions(mis);
        setOrganization(me.organization);
      }
    } catch (err) {
      console.error('Error refreshing portal data:', err);
    }
  }, []);

  useEffect(() => {
    refreshPublicMetrics();
    if (getStoredToken()) {
      fetchCurrentSession()
        .then((session) => {
          setUser(session.user);
          setOrganization(session.organization);
          refreshPortalData(session.user);
        })
        .catch(() => {
          setStoredToken(null);
        });
    }
  }, [refreshPublicMetrics, refreshPortalData]);

  function handleAuthenticated(session: AuthSessionResponse) {
    setUser(session.user);
    setOrganization(session.organization);
    setView('portal');
    refreshPortalData(session.user);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSignOut() {
    setStoredToken(null);
    setUser(null);
    setOrganization(null);
    setAdminOverview(null);
    setDonations([]);
    setMatches([]);
    setMissions([]);
    setView('public');
    refreshPublicMetrics();
  }

  function openAuth(mode: 'login' | 'register' | 'admin', role: Exclude<UserRole, 'admin'> = 'donor') {
    setAuthMode(mode);
    setAuthRole(role);
    setAuthModalOpen(true);
  }

  return (
    <>
      {view === 'public' || !user ? (
        <PublicHomepage
          metrics={metrics}
          currentUser={user}
          onOpenAuth={openAuth}
          onEnterWorkspace={() => {
            if (user) {
              setView('portal');
              refreshPortalData(user);
            } else {
              openAuth('login', 'donor');
            }
          }}
          onOpenJourney={() => setJourneyOpen(true)}
        />
      ) : (
        <PortalShell
          user={user}
          organization={organization}
          notifications={notifications}
          onRefreshNotifications={() => {
            fetchNotifications().then(setNotifications).catch(() => {});
          }}
          onBackToHome={() => {
            setView('public');
            refreshPublicMetrics();
          }}
          onSignOut={handleSignOut}
        >
          {user.role === 'donor' && (
            <DonorPortal
              organization={organization}
              donations={donations}
              matches={matches}
              missions={missions}
              onRefresh={() => refreshPortalData(user)}
            />
          )}
          {user.role === 'ngo' && (
            <NgoPortal
              organization={organization}
              eligibleDonations={donations}
              matches={matches}
              missions={missions}
              requests={ngoRequests}
              onRefresh={() => refreshPortalData(user)}
            />
          )}
          {user.role === 'volunteer' && (
            <VolunteerPortal
              organization={organization}
              missions={missions}
              onRefresh={() => refreshPortalData(user)}
            />
          )}
          {user.role === 'admin' && (
            <AdminPortal
              overview={adminOverview}
              onRefresh={() => refreshPortalData(user)}
            />
          )}
        </PortalShell>
      )}

      <AuthOnboardingModal
        open={authModalOpen}
        initialMode={authMode}
        initialRole={authRole}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <JourneyModal
        open={journeyOpen}
        onClose={() => setJourneyOpen(false)}
        onStartDonation={() => (user ? setView('portal') : openAuth('register', 'donor'))}
      />
    </>
  );
}
