interface JourneyModalProps {
  open: boolean;
  onClose: () => void;
  onStartDonation: () => void;
}

const NINE_STEPS = [
  {
    step: '01',
    actor: 'Food Donor',
    title: 'Surplus Intake & Photo Capture',
    detail: 'Kitchen logs dish description, weight (kg), prep timestamp, storage state, and pickup window.',
  },
  {
    step: '02',
    actor: 'Detection Agent',
    title: 'Classification & Meal Estimation',
    detail: 'Gemini AI standardizes category, meal equivalents, and allergen disclosures.',
  },
  {
    step: '03',
    actor: 'Safety Agent',
    title: 'Lahore Food Safety Screening',
    detail: 'Enforces ambient & hot-held temperature rules; routes borderline batches to a Food Safety Officer.',
  },
  {
    step: '04',
    actor: 'Matching Agent',
    title: 'Explainable NGO Ranking',
    detail: 'Scores verified NGOs by open intake capacity, cold-chain readiness, dietary fit, and proximity.',
  },
  {
    step: '05',
    actor: 'NGO Kitchen',
    title: 'One-Tap Intake Acceptance',
    detail: 'Community kitchen confirms headcount readiness and locks incoming capacity.',
  },
  {
    step: '06',
    actor: 'Logistics Agent',
    title: 'Volunteer Courier Dispatch',
    detail: 'Assigns nearest verified courier with appropriate insulated box or vehicle capacity.',
  },
  {
    step: '07',
    actor: 'Donor & Courier',
    title: 'QR Pickup Custody Scan',
    detail: 'Courier scans mission QR token at the donor kitchen door to start timed transit.',
  },
  {
    step: '08',
    actor: 'NGO & Courier',
    title: 'Recipient Delivery Confirmation',
    detail: 'Recipient supervisor confirms delivered kg and meal portions upon arrival.',
  },
  {
    step: '09',
    actor: 'Verification Agent',
    title: 'Audited Impact Ledger',
    detail: 'Audits custody chain and publishes verified kg and meal counts to live telemetry.',
  },
];

export function JourneyModal({ open, onClose, onStartDonation }: JourneyModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-deep-charcoal/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="journey-modal-title"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-light-outline-variant flex items-center justify-between gap-4">
          <div>
            <span className="font-label text-label-md text-light-secondary">End-to-End Architecture</span>
            <h2 id="journey-modal-title" className="font-headline text-headline-md text-light-on-surface">
              Full 9-Step Rescue Mission Journey
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded hover:bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            aria-label="Close journey modal"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-3 gap-4">
          {NINE_STEPS.map((item) => (
            <div
              key={item.step}
              className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-mono-md text-light-primary tabular-nums">
                  STEP {item.step}
                </span>
                <span className="font-label text-label-md text-light-on-surface-variant">
                  {item.actor}
                </span>
              </div>
              <h3 className="font-title text-title-md text-light-on-surface">{item.title}</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">{item.detail}</p>
            </div>
          ))}
        </div>

        <div className="px-6 py-4 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-4">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Coordinated by the Orchestrator Agent with human safety checkpoints.
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartDonation();
              }}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary"
            >
              Try Donor Intake
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
