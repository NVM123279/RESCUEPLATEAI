import { useState } from 'react';
import {
  claimDonation,
  createNgoRequest,
  deliverMission,
  respondToMatch,
  updateMyOrganization,
  verifyDeliveryWithAi,
} from '../../api';
import type {
  DonationMatch,
  DonationRecord,
  NgoFoodRequest,
  OrganizationProfile,
  RescueMission,
} from '../../types';
import { MissionStatusIndicator } from '../StatusBadge';

interface NgoPortalProps {
  organization: OrganizationProfile | null;
  eligibleDonations: DonationRecord[];
  matches: DonationMatch[];
  missions: RescueMission[];
  requests: NgoFoodRequest[];
  onRefresh: () => void;
}

export function NgoPortal({
  organization,
  eligibleDonations,
  matches,
  missions,
  requests,
  onRefresh,
}: NgoPortalProps) {
  const [claimAmounts, setClaimAmounts] = useState<Record<string, string>>({});
  const [reqCategory, setReqCategory] = useState('Cooked meals');
  const [reqKg, setReqKg] = useState('40');
  const [reqBeneficiaries, setReqBeneficiaries] = useState('100');
  const [reqUrgency, setReqUrgency] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [reqDietary, setReqDietary] = useState('Halal');
  const [capacityInput, setCapacityInput] = useState(
    String(organization?.dailyCapacityKg ?? 100)
  );
  const [deliveredKgInputs, setDeliveredKgInputs] = useState<Record<string, string>>({});
  const [discrepancyInputs, setDiscrepancyInputs] = useState<Record<string, string>>({});

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isVerified = organization?.verificationStatus === 'verified';
  const recommendedMatches = matches.filter((m) => m.status === 'recommended');

  async function handleClaimDonation(donation: DonationRecord) {
    setError(null);
    setNotice(null);
    const available = Number(
      (donation.totalQuantityKg - donation.allocatedQuantityKg).toFixed(1)
    );
    const requestedKg = Number(claimAmounts[donation.id] ?? available);
    setBusyId(donation.id);
    try {
      const res = await claimDonation(donation.id, requestedKg);
      setNotice(`Accepted ${res.mission.allocatedKg} kg (${res.mission.code}).`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim donation.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleMatchDecision(matchId: string, decision: 'accept' | 'reject') {
    setError(null);
    setNotice(null);
    setBusyId(matchId);
    try {
      await respondToMatch(matchId, decision);
      setNotice(
        decision === 'accept'
          ? 'AI recommendation accepted; rescue mission opened for pickup.'
          : 'Recommendation declined.'
      );
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to respond to match.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await createNgoRequest({
        foodCategory: reqCategory,
        requiredKg: Number(reqKg),
        beneficiaryCount: Number(reqBeneficiaries),
        urgency: reqUrgency,
        dietaryRestrictions: reqDietary,
        pickupPreference: 'volunteer_delivery',
      });
      setNotice('Food request posted.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit food request.');
    }
  }

  async function handleSaveCapacity() {
    setError(null);
    try {
      await updateMyOrganization({ dailyCapacityKg: Number(capacityInput) });
      setNotice('Updated daily intake capacity.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update capacity.');
    }
  }

  async function handleConfirmReceipt(mission: RescueMission) {
    setError(null);
    setNotice(null);
    setBusyId(mission.id);
    try {
      const kg = Number(deliveredKgInputs[mission.id] ?? mission.allocatedKg);
      await deliverMission(mission.id, {
        deliveredKg: kg,
        evidenceNotes: `Confirmed by ${organization?.name || 'NGO'} receiving team.`,
        discrepancyNotes: discrepancyInputs[mission.id] || undefined,
      });
      const verified = await verifyDeliveryWithAi(mission.id);
      setNotice(
        `Receipt confirmed and audited by Verification Agent: ${verified.audit.verificationSummary}`
      );
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Capacity & Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Remaining Capacity
          </span>
          <span className="font-mono text-headline-md text-light-primary tabular-nums">
            {organization?.remainingCapacityKg ?? 0} kg
          </span>
          <span className="text-body-sm text-light-on-surface-variant">
            of {organization?.dailyCapacityKg ?? 0} kg daily
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Eligible Surplus Nearby
          </span>
          <span className="font-mono text-headline-md text-light-secondary tabular-nums">
            {eligibleDonations.length}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Active Deliveries
          </span>
          <span className="font-mono text-headline-md text-info tabular-nums">
            {missions.filter((m) => m.status !== 'VERIFIED' && m.status !== 'CANCELLED').length}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Verified Food Received
          </span>
          <span className="font-mono text-headline-md text-success tabular-nums">
            {missions
              .filter((m) => m.status === 'VERIFIED')
              .reduce((s, m) => s + (m.deliveredKg ?? 0), 0)}{' '}
            kg
          </span>
        </div>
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

      {/* AI Recommendations */}
      {recommendedMatches.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            AI Matching Recommendations
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recommendedMatches.map((m) => (
              <div
                key={m.id}
                className="bg-light-surface-container-lowest border border-light-primary rounded-lg p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md text-light-on-surface">
                    Recommended Allocation: {m.allocatedKg} kg
                  </span>
                  <span className="font-mono text-mono-md text-light-secondary">
                    {m.matchScore}% match
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {m.rationale}
                </p>
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleMatchDecision(m.id, 'accept')}
                    className="flex-1 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                  >
                    Accept Allocation
                  </button>
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleMatchDecision(m.id, 'reject')}
                    className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-md"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Available Eligible Donations (Supports Partial Allocation) */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-light-outline-variant">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Available Eligible Food Donations
          </h2>
        </div>

        {!isVerified ? (
          <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
            Eligible donations become visible after an administrator verifies your NGO.
          </div>
        ) : eligibleDonations.length === 0 ? (
          <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
            No eligible unallocated donations currently listed.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant">
            {eligibleDonations.map((d) => {
              const remaining = Number((d.totalQuantityKg - d.allocatedQuantityKg).toFixed(1));
              return (
                <div
                  key={d.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-mono-md text-light-primary">
                      {d.code} · {d.pickupZone}
                    </span>
                    <h3 className="font-title text-title-md text-light-on-surface">{d.title}</h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {d.donorOrgName} · Available: <strong>{remaining} kg</strong> · Storage:{' '}
                      {d.storageCondition} · Expires: {new Date(d.expiresAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={1}
                      max={remaining}
                      step="0.5"
                      value={claimAmounts[d.id] ?? String(remaining)}
                      onChange={(e) =>
                        setClaimAmounts((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      className="w-24 px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-sm"
                    />
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => handleClaimDonation(d)}
                      className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary whitespace-nowrap"
                    >
                      {busyId === d.id ? 'Claiming...' : 'Claim kg'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Incoming Deliveries & Receipt Confirmation */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-light-outline-variant">
          <h3 className="font-headline text-headline-sm text-light-on-surface">
            Incoming Deliveries &amp; Receipt Confirmation
          </h3>
        </div>

        {missions.length === 0 ? (
          <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
            No active or completed rescue missions for your organization yet.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant">
            {missions.map((m) => (
              <div key={m.id} className="p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-mono-md text-light-primary">{m.code}</span>
                    <span className="font-title text-title-md text-light-on-surface">
                      {m.foodTitle} ({m.allocatedKg} kg)
                    </span>
                  </div>
                  <MissionStatusIndicator status={m.status} />
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Donor: {m.donorOrgName} ({m.pickupZone}) · Volunteer:{' '}
                  {m.volunteerName || 'Pending volunteer claim'}
                </p>

                {(m.status === 'COLLECTED' || m.status === 'DELIVERED') && (
                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-light-outline-variant">
                    <input
                      type="number"
                      step="0.5"
                      value={deliveredKgInputs[m.id] ?? String(m.deliveredKg ?? m.allocatedKg)}
                      onChange={(e) =>
                        setDeliveredKgInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      className="w-28 px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-sm"
                      placeholder="Kg received"
                    />
                    <input
                      type="text"
                      value={discrepancyInputs[m.id] ?? ''}
                      onChange={(e) =>
                        setDiscrepancyInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Optional discrepancy or condition notes"
                      className="flex-1 min-w-[200px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleConfirmReceipt(m)}
                      className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-90"
                    >
                      {busyId === m.id ? 'Verifying...' : 'Confirm Receipt & Verify'}
                    </button>
                  </div>
                )}

                {m.verificationSummary && (
                  <p className="font-body text-body-sm text-success">
                    Verification Audit: {m.verificationSummary}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Food Requests & Daily Capacity Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreateRequest}
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4"
        >
          <h3 className="font-headline text-headline-sm text-light-on-surface">
            Post Food Request
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-md mb-1">Food Category</label>
              <select
                value={reqCategory}
                onChange={(e) => setReqCategory(e.target.value)}
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
              >
                <option value="Cooked meals">Cooked meals</option>
                <option value="Bakery products">Bakery products</option>
                <option value="Grocery items">Grocery items</option>
                <option value="Fruits & Vegetables">Fruits &amp; Vegetables</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Required Quantity (kg)</label>
              <input
                type="number"
                min={5}
                value={reqKg}
                onChange={(e) => setReqKg(e.target.value)}
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-md mb-1">Beneficiary Headcount</label>
              <input
                type="number"
                min={1}
                value={reqBeneficiaries}
                onChange={(e) => setReqBeneficiaries(e.target.value)}
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Urgency</label>
              <select
                value={reqUrgency}
                onChange={(e) => setReqUrgency(e.target.value as 'normal' | 'high' | 'urgent')}
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Dietary Requirements</label>
            <input
              type="text"
              value={reqDietary}
              onChange={(e) => setReqDietary(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md self-start"
          >
            Submit Request
          </button>
          {requests.length > 0 && (
            <div className="pt-3 border-t border-light-outline-variant flex flex-col gap-2 text-body-sm">
              {requests.map((r) => (
                <div key={r.id} className="flex justify-between">
                  <span>
                    {r.foodCategory} ({r.requiredKg} kg · {r.beneficiaryCount} people)
                  </span>
                  <span className="font-mono capitalize">{r.urgency}</span>
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4 self-start">
          <h3 className="font-headline text-headline-sm text-light-on-surface">
            Organization Capacity Settings
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Update your daily food receiving capacity so the Matching Agent only allocates volumes
            your kitchen can safely store and distribute.
          </p>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={0}
              value={capacityInput}
              onChange={(e) => setCapacityInput(e.target.value)}
              className="w-32 px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-md"
            />
            <button
              type="button"
              onClick={handleSaveCapacity}
              className="px-4 py-2 rounded border border-light-primary text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
            >
              Update Capacity
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
