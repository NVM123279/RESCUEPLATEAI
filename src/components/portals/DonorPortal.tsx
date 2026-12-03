import { useState } from 'react';
import {
  analyzeDonationWithAi,
  classifyFoodWithAi,
  createDonation,
} from '../../api';
import type {
  DonationMatch,
  DonationRecord,
  OrganizationProfile,
  RescueMission,
  StorageCondition,
} from '../../types';
import { MissionStatusIndicator, SafetyStatusIndicator } from '../StatusBadge';

interface DonorPortalProps {
  organization: OrganizationProfile | null;
  donations: DonationRecord[];
  matches: DonationMatch[];
  missions: RescueMission[];
  onRefresh: () => void;
}

const LAHORE_ZONES = [
  'Gulberg III',
  'MM Alam Road',
  'Mall Road',
  'DHA Phase 5',
  'Model Town',
  'Johar Town',
  'Shadman',
  'Faisal Town',
];

export function DonorPortal({
  organization,
  donations,
  matches,
  missions,
  onRefresh,
}: DonorPortalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Cooked meals');
  const [description, setDescription] = useState('');
  const [quantityKg, setQuantityKg] = useState('');
  const [preparedAt, setPreparedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [storageCondition, setStorageCondition] = useState<StorageCondition>('hot_held');
  const [temperatureCelsius, setTemperatureCelsius] = useState('');
  const [packagingType, setPackagingType] = useState('Sealed food-grade containers');
  const [allergensInput, setAllergensInput] = useState('');
  const [pickupZone, setPickupZone] = useState(organization?.zone || 'Gulberg III');
  const [pickupAddress, setPickupAddress] = useState(organization?.address || '');
  const [pickupWindowStart, setPickupWindowStart] = useState('');
  const [pickupWindowEnd, setPickupWindowEnd] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);

  const [aiSuggestion, setAiSuggestion] = useState<{
    standardizedCategory: string;
    missingInformation: string[];
    allergenWarnings: string[];
    summary: string;
    confirmedByDonor: boolean;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isVerified = organization?.verificationStatus === 'verified';

  const reportedKg = donations
    .filter((d) => !d.isDraft)
    .reduce((s, d) => s + d.totalQuantityKg, 0);
  const acceptedKg = missions
    .filter((m) => m.status !== 'CANCELLED' && m.status !== 'FAILED')
    .reduce((s, m) => s + m.allocatedKg, 0);
  const collectedKg = missions.reduce((s, m) => s + (m.collectedKg ?? 0), 0);
  const verifiedKg = missions
    .filter((m) => m.status === 'VERIFIED')
    .reduce((s, m) => s + (m.deliveredKg ?? 0), 0);

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(reader.result as string);
    reader.readAsDataURL(file);
  }

  async function handleRunDetection() {
    setError(null);
    setNotice(null);
    if (!title.trim()) {
      setError('Enter a food name before running the Detection Agent.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await classifyFoodWithAi({
        title,
        description,
        category,
        packagingType,
        photoDataUrl,
      });
      setAiSuggestion({
        standardizedCategory: res.standardizedCategory,
        missingInformation: res.missingInformation,
        allergenWarnings: res.allergenWarnings,
        summary: res.summary,
        confirmedByDonor: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Detection Agent unavailable.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSubmitDonation(asDraft: boolean) {
    setError(null);
    setNotice(null);

    if (!asDraft && aiSuggestion && !aiSuggestion.confirmedByDonor) {
      setError('Please confirm the AI suggestions checkbox before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const allergens = allergensInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createDonation({
        title,
        category,
        description,
        totalQuantityKg: Number(quantityKg) || 0,
        unit: 'kg',
        preparedAt: preparedAt ? new Date(preparedAt).toISOString() : '',
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : '',
        storageCondition,
        temperatureCelsius: temperatureCelsius ? Number(temperatureCelsius) : undefined,
        packagingType,
        allergens,
        pickupZone,
        pickupAddress,
        pickupWindowStart,
        pickupWindowEnd,
        photoDataUrl,
        isDraft: asDraft,
        aiSuggestions: aiSuggestion ?? undefined,
      });

      setNotice(
        asDraft
          ? `Draft ${created.code} saved.`
          : `Donation ${created.code} submitted. Safety Status: ${created.safetyStatus}.`
      );
      setTitle('');
      setDescription('');
      setQuantityKg('');
      setTemperatureCelsius('');
      setAllergensInput('');
      setPhotoDataUrl(undefined);
      setAiSuggestion(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save donation.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRunOrchestrator(donationId: string) {
    setError(null);
    setNotice(null);
    setAnalyzingId(donationId);
    try {
      const res = await analyzeDonationWithAi(donationId);
      setNotice(
        `${res.orchestratorSummary} (${res.matches.length} verified NGO match recommendations generated)`
      );
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Orchestrator Agent failed.');
    } finally {
      setAnalyzingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Honest Distinct Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Reported Quantity
          </span>
          <span className="font-mono text-headline-md text-light-primary tabular-nums">
            {reportedKg} kg
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Accepted by NGOs
          </span>
          <span className="font-mono text-headline-md text-light-secondary tabular-nums">
            {acceptedKg} kg
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Collected by Couriers
          </span>
          <span className="font-mono text-headline-md text-info tabular-nums">
            {collectedKg} kg
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Verified Delivered
          </span>
          <span className="font-mono text-headline-md text-success tabular-nums">
            {verifiedKg} kg
          </span>
        </div>
      </div>

      {/* Donation Intake Form */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-5">
        <div className="border-b border-light-outline-variant pb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-label text-label-md text-light-secondary">
              Surplus Food Intake
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Report Surplus Food Batch
            </h2>
          </div>
          {!isVerified && (
            <span className="font-label text-label-md text-warning">
              Submission unlocks once Admin verifies your organization
            </span>
          )}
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Food Name *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Prepared Chicken Pulao Trays"
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
            >
              <option value="Cooked meals">Cooked meals</option>
              <option value="Bakery products">Bakery products</option>
              <option value="Fruits">Fruits</option>
              <option value="Vegetables">Vegetables</option>
              <option value="Dairy products">Dairy products</option>
              <option value="Packaged food">Packaged food</option>
              <option value="Grocery items">Grocery items</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Quantity (kg) *</label>
            <input
              type="number"
              min={0.5}
              step="0.5"
              value={quantityKg}
              onChange={(e) => setQuantityKg(e.target.value)}
              placeholder="0"
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-md"
            />
          </div>
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Description &amp; Ingredients</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe preparation method, ingredients, and container count"
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Prepared Date &amp; Time *</label>
            <input
              type="datetime-local"
              value={preparedAt}
              onChange={(e) => setPreparedAt(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Best-Before / Expiry *</label>
            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Storage Condition *</label>
            <select
              value={storageCondition}
              onChange={(e) => setStorageCondition(e.target.value as StorageCondition)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
            >
              <option value="hot_held">Hot Held (&ge; 60°C)</option>
              <option value="refrigerated">Refrigerated (0–8°C)</option>
              <option value="ambient_sealed">Ambient Sealed</option>
              <option value="frozen">Frozen (&le; -18°C)</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Temperature (°C)</label>
            <input
              type="number"
              step="0.5"
              value={temperatureCelsius}
              onChange={(e) => setTemperatureCelsius(e.target.value)}
              placeholder="e.g., 65 or 4"
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Packaging Type *</label>
            <input
              type="text"
              value={packagingType}
              onChange={(e) => setPackagingType(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">
              Allergens (comma-separated)
            </label>
            <input
              type="text"
              value={allergensInput}
              onChange={(e) => setAllergensInput(e.target.value)}
              placeholder="e.g., Dairy, Gluten, Nuts"
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Pickup Zone</label>
            <select
              value={pickupZone}
              onChange={(e) => setPickupZone(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
            >
              {LAHORE_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block font-label text-label-md mb-1">Collection Address *</label>
            <input
              type="text"
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-label text-label-md mb-1">Window Start</label>
              <input
                type="time"
                value={pickupWindowStart}
                onChange={(e) => setPickupWindowStart(e.target.value)}
                className="w-full px-2 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Window End</label>
              <input
                type="time"
                value={pickupWindowEnd}
                onChange={(e) => setPickupWindowEnd(e.target.value)}
                className="w-full px-2 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">
              Food Photograph (for Detection Agent)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="text-body-sm text-light-on-surface-variant"
            />
          </div>
          {photoDataUrl && (
            <img
              src={photoDataUrl}
              alt="Uploaded donation"
              className="w-20 h-14 object-cover rounded border border-light-outline-variant"
            />
          )}
        </div>

        {aiSuggestion && (
          <div className="bg-light-surface border border-light-primary rounded-md p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-title text-title-md text-light-primary">
                Detection Agent Suggestions (Donor Confirmation Required)
              </span>
              <span className="font-mono text-mono-md text-light-secondary">
                {aiSuggestion.standardizedCategory}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface">{aiSuggestion.summary}</p>
            {aiSuggestion.allergenWarnings.length > 0 && (
              <p className="font-body text-body-sm text-warning">
                Potential allergens to verify: {aiSuggestion.allergenWarnings.join(', ')}
              </p>
            )}
            {aiSuggestion.missingInformation.length > 0 && (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Missing info flagged: {aiSuggestion.missingInformation.join(', ')}
              </p>
            )}
            <label className="flex items-center gap-2 pt-2 font-label text-label-md text-light-on-surface">
              <input
                type="checkbox"
                checked={aiSuggestion.confirmedByDonor}
                onChange={(e) =>
                  setAiSuggestion({ ...aiSuggestion, confirmedByDonor: e.target.checked })
                }
              />
              <span>
                I confirm all quantities, preparation time, storage temperature, and allergens are
                accurately entered.
              </span>
            </label>
          </div>
        )}

        <div className="pt-3 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleRunDetection}
            disabled={aiLoading}
            className="px-4 py-2 rounded border border-light-primary bg-light-surface-container text-light-primary font-label text-label-md hover:bg-light-surface-container-high disabled:opacity-60"
          >
            {aiLoading ? 'Analyzing with Detection Agent...' : 'Analyze with Detection Agent'}
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={submitting || !isVerified}
              onClick={() => handleSubmitDonation(true)}
              className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={submitting || !isVerified}
              onClick={() => handleSubmitDonation(false)}
              className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Donation'}
            </button>
          </div>
        </div>
      </section>

      {/* My Donations & Match Recommendations */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-light-outline-variant flex items-center justify-between">
          <h3 className="font-headline text-headline-sm text-light-on-surface">
            My Donations &amp; AI Orchestration
          </h3>
        </div>

        {donations.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-light-on-surface-variant">
            No donations submitted yet. Use the form above to report your first surplus batch.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant">
            {donations.map((d) => {
              const dMatches = matches.filter((m) => m.donationId === d.id);
              const dMissions = missions.filter((m) => m.donationId === d.id);
              return (
                <div key={d.id} className="p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-mono-md text-light-primary">{d.code}</span>
                      <span className="font-title text-title-md text-light-on-surface">
                        {d.title || 'Untitled Draft'}
                      </span>
                      {d.isDraft && (
                        <span className="font-label text-label-md text-light-on-surface-variant">
                          (Draft)
                        </span>
                      )}
                    </div>
                    <SafetyStatusIndicator status={d.safetyStatus} />
                  </div>

                  <div className="font-body text-body-sm text-light-on-surface-variant flex flex-wrap gap-4">
                    <span>
                      Allocated: <strong className="font-mono">{d.allocatedQuantityKg}</strong> /{' '}
                      <strong className="font-mono">{d.totalQuantityKg} kg</strong>
                    </span>
                    <span>Zone: {d.pickupZone}</span>
                    <span>Storage: {d.storageCondition}</span>
                  </div>

                  {!d.isDraft && d.safetyStatus === 'ELIGIBLE' && (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={analyzingId === d.id}
                        onClick={() => handleRunOrchestrator(d.id)}
                        className="px-3.5 py-1.5 rounded border border-light-primary text-light-primary font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-60"
                      >
                        {analyzingId === d.id
                          ? 'Running Orchestrator...'
                          : 'Run Matching Agent Recommendations'}
                      </button>
                    </div>
                  )}

                  {dMatches.length > 0 && (
                    <div className="bg-light-surface border border-light-outline-variant rounded p-3 text-body-sm">
                      <span className="font-label text-label-md text-light-on-surface block mb-1">
                        Recipient Matches:
                      </span>
                      {dMatches.map((m) => (
                        <div key={m.id} className="flex items-center justify-between py-1">
                          <span>
                            {m.ngoName} ({m.ngoZone}) · {m.allocatedKg} kg · {m.rationale}
                          </span>
                          <span className="font-mono text-mono-md capitalize">{m.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {dMissions.length > 0 && (
                    <div className="flex flex-col gap-2 pt-1">
                      {dMissions.map((mis) => (
                        <div
                          key={mis.id}
                          className="flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-low rounded px-3 py-2 text-body-sm"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-light-primary">{mis.code}</span>
                            <span>
                              → {mis.ngoOrgName} ({mis.allocatedKg} kg)
                            </span>
                            <MissionStatusIndicator status={mis.status} />
                          </div>
                          <span className="font-mono text-mono-md text-light-on-surface">
                            Pickup Token: <strong>{mis.pickupToken}</strong>
                            {mis.pickupTokenUsed ? ' (Used)' : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
