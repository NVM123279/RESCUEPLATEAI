import { useState } from 'react';
import {
  claimMission,
  deliverMission,
  transitionMission,
  updateMyOrganization,
  verifyMissionPickup,
} from '../../api';
import type { OrganizationProfile, RescueMission } from '../../types';
import { MissionStatusIndicator } from '../StatusBadge';

interface VolunteerPortalProps {
  organization: OrganizationProfile | null;
  missions: RescueMission[];
  onRefresh: () => void;
}

export function VolunteerPortal({
  organization,
  missions,
  onRefresh,
}: VolunteerPortalProps) {
  const [tab, setTab] = useState<'available' | 'active' | 'history'>('available');
  const [tokenInputs, setTokenInputs] = useState<Record<string, string>>({});
  const [deliveredKgInputs, setDeliveredKgInputs] = useState<Record<string, string>>({});
  const [notesInputs, setNotesInputs] = useState<Record<string, string>>({});
  const [photoInputs, setPhotoInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isVerified = organization?.verificationStatus === 'verified';
  const availableMissions = missions.filter((m) => m.status === 'PICKUP_PENDING');
  const activeRuns = missions.filter(
    (m) => m.status === 'PICKUP_ASSIGNED' || m.status === 'COLLECTED'
  );
  const historyRuns = missions.filter(
    (m) =>
      m.status === 'DELIVERED' ||
      m.status === 'VERIFIED' ||
      m.status === 'FAILED' ||
      m.status === 'CANCELLED'
  );

  async function handleToggleAvailability() {
    if (!organization) return;
    setError(null);
    try {
      await updateMyOrganization({ isAvailable: !organization.isAvailable });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability.');
    }
  }

  async function handleClaim(missionId: string) {
    setError(null);
    setNotice(null);
    setBusyId(missionId);
    try {
      const m = await claimMission(missionId);
      setNotice(`Assigned ${m.code}. Proceed to ${m.donorOrgName} (${m.pickupAddress}).`);
      setTab('active');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim mission.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerifyPickup(mission: RescueMission) {
    setError(null);
    setNotice(null);
    const token = (tokenInputs[mission.id] || '').trim();
    if (!token) {
      setError('Enter the one-time pickup token provided by the donor.');
      return;
    }
    setBusyId(mission.id);
    try {
      const m = await verifyMissionPickup(mission.id, token, mission.allocatedKg);
      setNotice(`Pickup token verified for ${m.code}. Proceed to ${m.ngoOrgName}.`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pickup verification failed.');
    } finally {
      setBusyId(null);
    }
  }

  function handleDeliveryPhoto(missionId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () =>
      setPhotoInputs((prev) => ({ ...prev, [missionId]: reader.result as string }));
    reader.readAsDataURL(file);
  }

  async function handleRecordDelivery(mission: RescueMission) {
    setError(null);
    setNotice(null);
    setBusyId(mission.id);
    try {
      const kg = Number(deliveredKgInputs[mission.id] ?? mission.allocatedKg);
      const m = await deliverMission(mission.id, {
        deliveredKg: kg,
        evidenceNotes: notesInputs[mission.id] || 'Delivered to NGO receiving staff.',
        deliveryPhotoDataUrl: photoInputs[mission.id],
      });
      setNotice(
        `Delivery recorded for ${m.code} (${m.deliveredKg} kg). Awaiting recipient/Verification Agent confirmation.`
      );
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record delivery.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelMission(missionId: string) {
    setError(null);
    setBusyId(missionId);
    try {
      await transitionMission(missionId, 'CANCELLED', 'Cancelled by volunteer prior to pickup.');
      setNotice('Mission returned to queue.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel mission.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <div className="bg-light-primary text-light-on-primary rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-label text-label-md text-lime-accent">
            Volunteer Courier · {organization?.city || 'Lahore'}
          </span>
          <h2 className="font-headline text-headline-sm">{organization?.name}</h2>
          <p className="font-body text-body-sm text-light-on-primary/85 capitalize">
            {organization?.vehicleType || 'motorbike'} · Max {organization?.carryingCapacityKg ?? 25} kg ·{' '}
            {organization?.zone}
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleAvailability}
          className={`min-h-[44px] px-4 py-2 rounded font-label text-label-md ${
            organization?.isAvailable
              ? 'bg-lime-accent text-deep-forest'
              : 'border border-light-on-primary/40 text-light-on-primary'
          }`}
        >
          {organization?.isAvailable ? 'Available for Missions' : 'Unavailable'}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 p-1 bg-light-surface-container-low border border-light-outline-variant rounded-lg">
        <button
          type="button"
          onClick={() => setTab('available')}
          className={`min-h-[44px] px-3 py-2 rounded font-label text-label-md ${
            tab === 'available'
              ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
              : 'text-light-on-surface-variant'
          }`}
        >
          Open ({availableMissions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`min-h-[44px] px-3 py-2 rounded font-label text-label-md ${
            tab === 'active'
              ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
              : 'text-light-on-surface-variant'
          }`}
        >
          Active ({activeRuns.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`min-h-[44px] px-3 py-2 rounded font-label text-label-md ${
            tab === 'history'
              ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
              : 'text-light-on-surface-variant'
          }`}
        >
          History ({historyRuns.length})
        </button>
      </div>

      {error && (
        <div className="p-3 rounded bg-light-error-container text-light-on-error-container text-body-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded bg-success-container text-on-success-container text-body-sm">
          {notice}
        </div>
      )}

      {tab === 'available' && (
        <div className="flex flex-col gap-4">
          {!isVerified ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 text-center text-body-sm text-light-on-surface-variant">
              Available missions appear after an administrator verifies your volunteer account.
            </div>
          ) : availableMissions.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 text-center text-body-sm text-light-on-surface-variant">
              No open NGO-accepted pickups awaiting a volunteer right now.
            </div>
          ) : (
            availableMissions.map((m) => (
              <article
                key={m.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-md text-light-primary">{m.code}</span>
                  <span className="font-mono text-mono-md text-light-secondary tabular-nums">
                    {m.allocatedKg} kg
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-light-on-surface">{m.foodTitle}</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Pickup: {m.donorOrgName} ({m.pickupZone} — {m.pickupAddress})
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Deliver to: {m.ngoOrgName} ({m.deliveryZone} — {m.deliveryAddress})
                </p>
                <p className="font-body text-body-sm text-light-on-surface">
                  Requirement: {m.transportRequirement} · Window: {m.pickupWindow}
                </p>
                <button
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() => handleClaim(m.id)}
                  className="min-h-[44px] w-full py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-60"
                >
                  {busyId === m.id ? 'Assigning...' : 'Accept Rescue Mission'}
                </button>
              </article>
            ))
          )}
        </div>
      )}

      {tab === 'active' && (
        <div className="flex flex-col gap-4">
          {activeRuns.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 text-center text-body-sm text-light-on-surface-variant">
              No active missions assigned to you.
            </div>
          ) : (
            activeRuns.map((m) => (
              <article
                key={m.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-md text-light-primary">{m.code}</span>
                  <MissionStatusIndicator status={m.status} />
                </div>
                <h3 className="font-title text-title-lg text-light-on-surface">
                  {m.foodTitle} ({m.allocatedKg} kg)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-light-surface border border-light-outline-variant rounded p-3 text-body-sm">
                  <div>
                    <strong className="block">Pickup</strong>
                    <span>{m.donorOrgName}</span>
                    <span className="block text-light-on-surface-variant">{m.pickupAddress}</span>
                  </div>
                  <div>
                    <strong className="block">Dropoff</strong>
                    <span>{m.ngoOrgName}</span>
                    <span className="block text-light-on-surface-variant">{m.deliveryAddress}</span>
                  </div>
                </div>

                {m.status === 'PICKUP_ASSIGNED' ? (
                  <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant">
                    <label className="font-label text-label-md text-light-on-surface">
                      Enter One-Time Pickup Token from Donor
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={tokenInputs[m.id] ?? ''}
                        onChange={(e) =>
                          setTokenInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder="e.g., RP-XXXX-1234"
                        className="flex-1 min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-mono-md"
                      />
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => handleVerifyPickup(m)}
                        className="min-h-[44px] px-5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                      >
                        Verify Pickup
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelMission(m.id)}
                      className="self-start text-body-sm text-light-error hover:underline"
                    >
                      Cancel Assignment
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-label text-label-md mb-1">
                          Delivered Quantity (kg)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          value={deliveredKgInputs[m.id] ?? String(m.allocatedKg)}
                          onChange={(e) =>
                            setDeliveredKgInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-label text-label-md mb-1">
                          Evidence Photograph (Optional)
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleDeliveryPhoto(m.id, e)}
                          className="text-body-sm"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={notesInputs[m.id] ?? ''}
                      onChange={(e) =>
                        setNotesInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Handoff notes (recipient representative name, container state)"
                      className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleRecordDelivery(m)}
                      className="min-h-[44px] w-full py-2.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg"
                    >
                      {busyId === m.id ? 'Recording...' : 'Submit Delivery Evidence'}
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="flex flex-col gap-3">
          {historyRuns.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 text-center text-body-sm text-light-on-surface-variant">
              No completed mission history yet.
            </div>
          ) : (
            historyRuns.map((m) => (
              <div
                key={m.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-md text-light-primary">{m.code}</span>
                  <MissionStatusIndicator status={m.status} />
                </div>
                <span className="font-title text-title-md">{m.foodTitle}</span>
                <span className="text-body-sm text-light-on-surface-variant">
                  {m.deliveredKg ?? m.allocatedKg} kg · {m.verificationSummary || m.ngoOrgName}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
