export type InfoTopic = 'safety' | 'privacy' | 'terms' | null;

interface InfoModalProps {
  topic: InfoTopic;
  onClose: () => void;
}

export function InfoModal({ topic, onClose }: InfoModalProps) {
  if (!topic) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-deep-charcoal/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-light-outline-variant flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            {topic === 'safety' && 'Food Safety & Eligibility Standards'}
            {topic === 'privacy' && 'Privacy & Data Governance Policy'}
            {topic === 'terms' && 'Terms & Conditions of Service'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-light-surface-container-low"
            aria-label="Close dialog"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex flex-col gap-4 font-body text-body-md text-light-on-surface-variant">
          {topic === 'safety' && (
            <>
              <p className="text-light-on-surface font-semibold">
                Deterministic Rules + Qualified Human Review
              </p>
              <p>
                RescuePlate AI never allows automated AI models to certify food as safe. Every
                surplus batch must declare preparation timestamp, best-before expiry window,
                storage condition, temperature (where applicable), packaging type, and allergens.
              </p>
              <p>
                Batches with incomplete fields enter <strong>INFORMATION_REQUIRED</strong>. Expired
                food is blocked as <strong>EXPIRED</strong>. Perishable cooked meals or dairy held
                at ambient temperature or outside safe thermal thresholds (hot-held &lt; 60°C or
                refrigerated &gt; 8°C) are routed to <strong>REQUIRES_HUMAN_REVIEW</strong> or{' '}
                <strong>REJECTED</strong>.
              </p>
            </>
          )}

          {topic === 'privacy' && (
            <>
              <p className="text-light-on-surface font-semibold">
                Operational Data &amp; Access Control
              </p>
              <p>
                RescuePlate AI collects organization details, donation logs, pickup coordinates,
                and delivery verification evidence solely to coordinate safe food redistribution.
              </p>
              <p>
                Access is strictly enforced server-side by authenticated user role: donors see their
                own submissions, verified NGOs see eligible offers, volunteers see assigned or open
                pickups, and administrators maintain audited oversight.
              </p>
            </>
          )}

          {topic === 'terms' && (
            <>
              <p className="text-light-on-surface font-semibold">
                Partner Responsibilities &amp; Honest Operations
              </p>
              <p>
                Donors affirm that reported food attributes, preparation times, and allergen
                disclosures are accurate. Recipient NGOs confirm intake capacity before claiming
                batches. Volunteers agree to maintain food hygiene and verify one-time custody
                tokens at handoff.
              </p>
              <p>
                RescuePlate AI does not guarantee that every surplus batch will be matched or
                rescued; unallocated, expired, or rejected donations are recorded transparently.
              </p>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-light-outline-variant flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
