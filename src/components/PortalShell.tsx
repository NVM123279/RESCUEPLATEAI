import { useState, type ReactNode } from 'react';
import { markNotificationRead } from '../api';
import type { AppNotification, OrganizationProfile, SafeUser } from '../types';
import { BrandMark } from './BrandMark';
import { OrgVerificationIndicator } from './StatusBadge';

interface PortalShellProps {
  user: SafeUser;
  organization: OrganizationProfile | null;
  notifications: AppNotification[];
  onRefreshNotifications: () => void;
  onBackToHome: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function PortalShell({
  user,
  organization,
  notifications,
  onRefreshNotifications,
  onBackToHome,
  onSignOut,
  children,
}: PortalShellProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  async function handleReadNotif(id: string) {
    await markNotificationRead(id).catch(() => {});
    onRefreshNotifications();
  }

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      <header className="sticky top-0 z-30 bg-light-surface border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackToHome}
            className="flex items-center gap-2 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
          >
            <BrandMark size={26} />
            <span className="font-headline text-title-md text-light-on-surface tracking-tight whitespace-nowrap shrink-0">
              RescuePlate AI
            </span>
          </button>

          <div className="hidden md:flex items-center gap-4 text-body-sm text-light-on-surface-variant">
            <span className="font-title text-title-md text-light-on-surface">
              {user.role === 'donor' && 'Food Donor Portal'}
              {user.role === 'ngo' && 'NGO / Recipient Portal'}
              {user.role === 'volunteer' && 'Volunteer Courier Portal'}
              {user.role === 'admin' && 'Administrator & AI Command Center'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{user.fullName}</span>
            {organization && (
              <>
                <span aria-hidden="true">·</span>
                <OrgVerificationIndicator status={organization.verificationStatus} />
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              aria-label="Toggle notifications"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                notifications
              </span>
              <span className="font-mono tabular-nums">{unreadCount}</span>
            </button>

            <button
              type="button"
              onClick={onBackToHome}
              className="px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              Website
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg shadow-lg z-40 overflow-hidden">
                <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between">
                  <span className="font-title text-title-md text-light-on-surface">
                    Notifications ({unreadCount} unread)
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-light-outline-variant">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-center text-body-sm text-light-on-surface-variant">
                      No notifications recorded yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleReadNotif(n.id)}
                        className={`w-full text-left p-3.5 hover:bg-light-surface transition-colors ${
                          n.read ? 'opacity-70' : 'bg-light-surface-container-low/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-md text-light-on-surface">
                            {n.title}
                          </span>
                          {!n.read && (
                            <span className="font-label text-xs text-light-secondary">New</span>
                          )}
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                          {n.message}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {organization && organization.verificationStatus !== 'verified' && (
        <div className="bg-warning-container text-on-warning-container border-b border-light-outline-variant">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-3 flex flex-wrap items-center justify-between gap-3 text-body-sm">
            <div>
              <strong>Account Verification Status: {organization.verificationStatus === 'pending_verification' ? 'Pending Administrator Review' : 'Declined'}.</strong>{' '}
              {organization.verificationStatus === 'pending_verification'
                ? 'Live food donations, claims, and courier assignments unlock once an authorized administrator verifies your organization.'
                : 'Contact operations if you need re-verification.'}
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-8">
        {children}
      </main>
    </div>
  );
}
