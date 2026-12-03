import { useState } from 'react';
import {
  reviewDonationSafety,
  runForecastDemand,
  verifyOrganization,
  type AdminOverviewResponse,
} from '../../api';
import type { AgentName } from '../../types';
import {
  MissionStatusIndicator,
  OrgVerificationIndicator,
  SafetyStatusIndicator,
} from '../StatusBadge';

interface AdminPortalProps {
  overview: AdminOverviewResponse | null;
  onRefresh: () => void;
}

const ALL_SEVEN_AGENTS: Array<{ name: AgentName; purpose: string }> = [
  { name: 'Detection Agent', purpose: 'Food classification & photo attribute checks' },
  { name: 'Forecasting Agent', purpose: 'Supply & demand estimation from recorded history' },
  { name: 'Matching Agent', purpose: 'Verified NGO ranking within capacity limits' },
  { name: 'Safety Agent', purpose: 'Deterministic safety screening & escalation' },
  { name: 'Logistics Agent', purpose: 'Courier availability & pickup timing' },
  { name: 'Verification Agent', purpose: 'Custody token & delivery evidence audit' },
  { name: 'Orchestrator Agent', purpose: 'Stateful workflow execution & human approvals' },
];

export function AdminPortal({ overview, onRefresh }: AdminPortalProps) {
  const [tab, setTab] = useState<'operations' | 'safety' | 'ai' | 'audit'>('operations');
  const [safetyNotes, setSafetyNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [forecastBusy, setForecastBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!overview) {
    return (
      <div className="p-8 text-center font-body text-body-md text-light-on-surface-variant">
        Loading administrator overview...
      </div>
    );
  }

  const { metrics, organizations, donations, missions, agentRuns, forecasts, inquiries, auditLogs } =
    overview;
  const safetyQueue = donations.filter(
    (d) => !d.isDraft && (d.safetyStatus === 'REQUIRES_HUMAN_REVIEW' || d.safetyStatus === 'PENDING_REVIEW')
  );

  async function handleVerifyOrg(orgId: string, status: 'verified' | 'rejected') {
    setError(null);
    setBusyId(orgId);
    try {
      await verifyOrganization(orgId, status);
      setNotice(`Organization marked ${status}.`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update organization.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSafetyDecision(donationId: string, status: 'ELIGIBLE' | 'REJECTED') {
    setError(null);
    setBusyId(donationId);
    try {
      await reviewDonationSafety(donationId, status, safetyNotes[donationId] || '');
      setNotice(`Donation safety decision recorded: ${status}.`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit safety decision.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRunForecast() {
    setError(null);
    setNotice(null);
    setForecastBusy(true);
    try {
      const res = await runForecastDemand();
      setNotice(res.summary);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Forecasting Agent failed.');
    } finally {
      setForecastBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Real Platform Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Reported / Verified
          </span>
          <span className="font-mono text-title-lg text-light-primary tabular-nums">
            {metrics.reportedKg} / {metrics.verifiedKg} kg
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Verified Partners
          </span>
          <span className="font-mono text-title-lg text-light-secondary tabular-nums">
            {metrics.activeDonors + metrics.verifiedNgos + metrics.activeVolunteers}
          </span>
          <span className="text-body-sm text-light-on-surface-variant block">
            {metrics.pendingVerifications} pending
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Safety Queue
          </span>
          <span className="font-mono text-title-lg text-warning tabular-nums">
            {metrics.pendingSafetyReviews}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Active / Failed Missions
          </span>
          <span className="font-mono text-title-lg text-light-on-surface tabular-nums">
            {metrics.activeMissionsCount} / {metrics.failedOrCancelledMissions}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-md text-light-on-surface-variant block">
            Agent Runs Recorded
          </span>
          <span className="font-mono text-title-lg text-light-primary tabular-nums">
            {agentRuns.length}
          </span>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-light-outline-variant pb-3">
        {(
          [
            ['operations', 'Organizations & Missions'],
            ['safety', `Food Safety (${safetyQueue.length})`],
            ['ai', 'AI Command Center'],
            ['audit', 'Inquiries & Audit Logs'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors ${
              tab === key
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
            }`}
          >
            {label}
          </button>
        ))}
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

      {tab === 'operations' && (
        <div className="flex flex-col gap-6">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-light-outline-variant">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Partner Organizations &amp; Verification
              </h2>
            </div>
            {organizations.length === 0 ? (
              <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
                No registered partner organizations yet.
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {organizations.map((org) => (
                  <div
                    key={org.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-title text-title-md text-light-on-surface">
                          {org.name}
                        </span>
                        <span className="font-mono text-mono-md uppercase text-light-on-surface-variant">
                          {org.role}
                        </span>
                        <OrgVerificationIndicator status={org.verificationStatus} />
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                        {org.zone}, {org.city} · {org.address} · {org.contactPhone}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {org.verificationStatus !== 'verified' && (
                        <button
                          type="button"
                          disabled={busyId === org.id}
                          onClick={() => handleVerifyOrg(org.id, 'verified')}
                          className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary"
                        >
                          Verify Partner
                        </button>
                      )}
                      {org.verificationStatus !== 'rejected' && (
                        <button
                          type="button"
                          disabled={busyId === org.id}
                          onClick={() => handleVerifyOrg(org.id, 'rejected')}
                          className="px-3.5 py-2 rounded border border-light-error text-light-error font-label text-label-md"
                        >
                          Decline
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-light-outline-variant">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Rescue Missions Monitor
              </h2>
            </div>
            {missions.length === 0 ? (
              <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
                No rescue missions created yet.
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {missions.map((m) => (
                  <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="font-mono text-mono-md text-light-primary mr-3">
                        {m.code}
                      </span>
                      <span className="font-title text-title-md">{m.foodTitle}</span>
                      <span className="block text-body-sm text-light-on-surface-variant">
                        {m.donorOrgName} → {m.ngoOrgName} ({m.allocatedKg} kg)
                      </span>
                    </div>
                    <MissionStatusIndicator status={m.status} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'safety' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Food Safety Officer Queue
            </h2>
          </div>
          {safetyQueue.length === 0 ? (
            <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
              No donations currently awaiting human safety review.
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant">
              {safetyQueue.map((d) => (
                <div key={d.id} className="p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-mono-md text-light-primary mr-2">
                        {d.code}
                      </span>
                      <span className="font-title text-title-md">{d.title}</span>
                    </div>
                    <SafetyStatusIndicator status={d.safetyStatus} />
                  </div>
                  <p className="text-body-sm text-light-on-surface-variant">
                    {d.donorOrgName} · {d.totalQuantityKg} kg · Storage: {d.storageCondition} (
                    {d.temperatureCelsius ?? 'not recorded'}°C)
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      value={safetyNotes[d.id] ?? ''}
                      onChange={(e) =>
                        setSafetyNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      placeholder="Reviewer inspection notes"
                      className="flex-1 min-w-[220px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => handleSafetyDecision(d.id, 'ELIGIBLE')}
                      className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                    >
                      Approve Eligible
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => handleSafetyDecision(d.id, 'REJECTED')}
                      className="px-4 py-2 rounded border border-light-error text-light-error font-label text-label-md"
                    >
                      Reject Batch
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'ai' && (
        <div className="flex flex-col gap-6">
          {/* 7 Agent Health Cards Grounded Strictly in Real Run History */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {ALL_SEVEN_AGENTS.map((a) => {
              const runsForAgent = agentRuns.filter((r) => r.agent === a.name);
              const failedCount = runsForAgent.filter((r) => r.status === 'failed').length;
              const latest = runsForAgent[0];
              return (
                <div
                  key={a.name}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-2"
                >
                  <span className="font-title text-title-md text-light-on-surface">{a.name}</span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{a.purpose}</p>
                  <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between font-mono text-xs text-light-on-surface-variant tabular-nums">
                    <span>Runs: {runsForAgent.length}</span>
                    <span>Failed: {failedCount}</span>
                  </div>
                  <span className="font-body text-xs text-light-on-surface-variant">
                    {latest ? `Latest: ${latest.status}` : 'No executions recorded yet'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Forecasting Agent */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  Forecasting Agent (Estimates Only)
                </h3>
                <p className="text-body-sm text-light-on-surface-variant">
                  Generates supply/demand estimates strictly when sufficient recorded donations exist.
                </p>
              </div>
              <button
                type="button"
                disabled={forecastBusy}
                onClick={handleRunForecast}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
              >
                {forecastBusy ? 'Running Forecasting Agent...' : 'Run Forecasting Agent'}
              </button>
            </div>
            {forecasts.length === 0 ? (
              <p className="text-body-sm text-light-on-surface-variant">
                No forecasts generated yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {forecasts.map((f) => (
                  <div
                    key={f.zone}
                    className="bg-light-surface border border-light-outline-variant rounded p-4 flex flex-col gap-1"
                  >
                    <strong className="font-title">{f.zone}</strong>
                    <span className="font-mono text-body-sm">
                      Est. Surplus: {f.estimatedSurplusKg} kg · Est. Demand: {f.estimatedDemandKg} kg
                    </span>
                    <span className="text-body-sm text-light-on-surface-variant">
                      {f.recommendation} ({f.confidenceNote})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Persisted Agent Runs Table */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-light-outline-variant">
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                Persisted Agent Runs
              </h3>
            </div>
            {agentRuns.length === 0 ? (
              <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
                No AI agent runs recorded yet. Runs appear as users trigger Detection, Matching,
                Forecasting, or Verification workflows.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-label text-label-md text-light-on-surface-variant">
                      <th className="py-3 px-4">Agent</th>
                      <th className="py-3 px-4">Trigger &amp; Output</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant text-body-sm">
                    {agentRuns.map((run) => (
                      <tr key={run.id}>
                        <td className="py-3 px-4 font-title text-light-on-surface whitespace-nowrap">
                          {run.agent}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">{run.trigger}</div>
                          <div className="text-light-on-surface-variant">{run.outputSummary}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs">{run.status}</td>
                        <td className="py-3 px-4 font-mono text-right tabular-nums whitespace-nowrap">
                          {run.latencyMs} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-light-outline-variant">
              <h3 className="font-headline text-headline-sm">Public Inquiries ({inquiries.length})</h3>
            </div>
            <div className="divide-y divide-light-outline-variant">
              {inquiries.length === 0 ? (
                <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
                  No public inquiries received yet.
                </div>
              ) : (
                inquiries.map((inq) => (
                  <div key={inq.id} className="p-4 text-body-sm">
                    <div className="font-title">
                      {inq.name} · {inq.organizationName || inq.inquiryType}
                    </div>
                    <div className="text-light-on-surface-variant">{inq.email}</div>
                    <p className="mt-1">{inq.message}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-light-outline-variant">
              <h3 className="font-headline text-headline-sm">Security &amp; Audit Logs</h3>
            </div>
            <div className="divide-y divide-light-outline-variant max-h-96 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <div className="p-6 text-center text-body-sm text-light-on-surface-variant">
                  No audit log entries yet.
                </div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 text-body-sm">
                    <div className="flex justify-between font-mono text-xs text-light-primary">
                      <span>{log.action}</span>
                      <span>{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-light-on-surface mt-0.5">{log.details}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
