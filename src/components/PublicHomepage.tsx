import { useState } from 'react';
import { submitInquiry } from '../api';
import type { PlatformMetrics, SafeUser, UserRole } from '../types';
import { BrandMark } from './BrandMark';
import { InfoModal, type InfoTopic } from './InfoModal';

interface PublicHomepageProps {
  metrics: PlatformMetrics | null;
  currentUser: SafeUser | null;
  onOpenAuth: (mode: 'login' | 'register' | 'admin', role?: Exclude<UserRole, 'admin'>) => void;
  onEnterWorkspace: () => void;
  onOpenJourney: () => void;
}

function ResilientImage({
  src,
  alt,
  className,
  fallbackLabel,
  fallbackIcon,
}: {
  src: string;
  alt: string;
  className: string;
  fallbackLabel: string;
  fallbackIcon: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} bg-light-surface-container flex flex-col items-center justify-center gap-2 text-light-primary p-6 text-center`}
      >
        <span className="material-symbols-outlined text-4xl" aria-hidden="true">
          {fallbackIcon}
        </span>
        <span className="font-title text-title-md">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

const FAQS = [
  {
    q: 'How is food safety enforced before a donation reaches an NGO?',
    a: 'Every submission passes deterministic rules checking preparation time, storage condition, temperature, packaging, and expiration. Incomplete or borderline batches are flagged as REQUIRES_HUMAN_REVIEW for an authorized Food Safety Officer. AI never auto-certifies food safety.',
  },
  {
    q: 'What happens if no verified NGO has open capacity?',
    a: 'RescuePlate AI never fabricates recipients or forces unsafe matches. Unmatched batches remain visible as unallocated supply and expire cleanly if no verified organization accepts them within the safety window.',
  },
  {
    q: 'How are platform impact numbers calculated?',
    a: 'Impact metrics strictly separate reported, accepted, collected, delivered, and verified weights. Only deliveries confirmed by recipient receipt and audited by the Verification Agent count toward Verified Food Rescued.',
  },
  {
    q: 'Can anyone register as a platform administrator?',
    a: 'No. Public sign-up is strictly limited to Food Donors, NGO / Recipient organizations, and Volunteer couriers. Administrator accounts require server-configured authorization.',
  },
];

export function PublicHomepage({
  metrics,
  currentUser,
  onOpenAuth,
  onEnterWorkspace,
  onOpenJourney,
}: PublicHomepageProps) {
  const [infoTopic, setInfoTopic] = useState<InfoTopic>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [inqName, setInqName] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqOrg, setInqOrg] = useState('');
  const [inqType, setInqType] = useState<
    'donor_partnership' | 'ngo_partnership' | 'volunteer' | 'general'
  >('donor_partnership');
  const [inqMessage, setInqMessage] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqStatus, setInqStatus] = useState<string | null>(null);
  const [inqError, setInqError] = useState<string | null>(null);

  async function handleInquirySubmit(e: React.FormEvent) {
    e.preventDefault();
    setInqError(null);
    setInqStatus(null);
    setInqSubmitting(true);
    try {
      await submitInquiry({
        name: inqName,
        email: inqEmail,
        phone: inqPhone,
        organizationName: inqOrg,
        inquiryType: inqType,
        city: 'Lahore',
        message: inqMessage,
      });
      setInqStatus('Inquiry recorded. An administrator will review your submission.');
      setInqName('');
      setInqEmail('');
      setInqPhone('');
      setInqOrg('');
      setInqMessage('');
    } catch (err) {
      setInqError(err instanceof Error ? err.message : 'Unable to submit inquiry.');
    } finally {
      setInqSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-sm border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
          >
            <BrandMark size={26} />
            <span className="font-headline text-title-md text-light-on-surface tracking-tight whitespace-nowrap shrink-0">
              RescuePlate AI
            </span>
          </a>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
            <a
              href="#top"
              className="font-label text-label-lg text-light-primary whitespace-nowrap shrink-0 hover:underline underline-offset-4"
            >
              Home
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#technology"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Our Technology
            </a>
            <a
              href="#impact"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Impact
            </a>
            <a
              href="#mission"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              About
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary whitespace-nowrap shrink-0"
              >
                <span>Open Portal ({currentUser.role.toUpperCase()})</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login', 'donor')}
                  className="px-2.5 py-2 rounded font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'donor')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-150 hover:bg-light-secondary whitespace-nowrap shrink-0"
                >
                  <span>Get Started</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-6">
              <div className="flex items-center gap-2 text-light-on-surface-variant">
                <span
                  className="material-symbols-outlined text-light-secondary text-body-sm"
                  aria-hidden="true"
                >
                  location_on
                </span>
                <span className="font-label text-label-md text-light-on-surface">
                  Launching in Lahore, Pakistan · From Surplus to Someone&apos;s Next Meal
                </span>
              </div>

              <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-light-on-surface text-balance">
                Good Food Should Never Go to Waste.
              </h1>

              <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
                RescuePlate AI connects surplus food with organizations that need it through
                intelligent matching, coordinated logistics, and transparent delivery verification.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    currentUser ? onEnterWorkspace() : onOpenAuth('register', 'donor')
                  }
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-150 hover:bg-light-secondary whitespace-nowrap shrink-0"
                >
                  <span>Donate Surplus Food</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    currentUser ? onEnterWorkspace() : onOpenAuth('register', 'ngo')
                  }
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg transition-colors duration-150 hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
                >
                  <span>Become a Partner</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-light-outline-variant">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    AI Safety Review
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Rules + human oversight
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Verified NGOs
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Capacity-checked kitchens
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Chain of Custody
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    One-time token handoff
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col gap-4">
              <div className="rounded-lg overflow-hidden border border-light-outline-variant bg-light-surface-container-lowest shadow-sm">
                <ResilientImage
                  src="/src/assets/images/hero_food_rescue_1796296112049.jpg"
                  alt="Restaurant kitchen staff packing surplus meals into sealed containers with a volunteer courier ready for community delivery in Lahore"
                  className="w-full h-72 sm:h-80 lg:h-96 object-cover"
                  fallbackLabel="Lahore Food Rescue Dispatch"
                  fallbackIcon="local_shipping"
                />
                <div className="p-4 bg-light-surface-container-lowest border-t border-light-outline-variant grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex items-center gap-2.5 p-1.5">
                    <span
                      className="material-symbols-outlined text-light-secondary text-title-lg"
                      aria-hidden="true"
                    >
                      restaurant
                    </span>
                    <div className="flex flex-col">
                      <span className="font-label text-label-md text-light-on-surface">
                        Food Donor
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Logs surplus batch
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 p-1.5">
                    <span
                      className="material-symbols-outlined text-light-primary text-title-lg"
                      aria-hidden="true"
                    >
                      hub
                    </span>
                    <div className="flex flex-col">
                      <span className="font-label text-label-md text-light-on-surface">
                        AI Orchestrator
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Screens &amp; matches
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 p-1.5">
                    <span
                      className="material-symbols-outlined text-light-secondary text-title-lg"
                      aria-hidden="true"
                    >
                      local_shipping
                    </span>
                    <div className="flex flex-col">
                      <span className="font-label text-label-md text-light-on-surface">
                        Volunteer &amp; NGO
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Delivers with proof
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 1 & 2. Food Waste Problem & Food Insecurity Challenge (Credible UNEP & FAO Sources) */}
        <section className="bg-light-surface-container-lowest border-y border-light-outline-variant py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <div className="max-w-2xl mb-12 flex flex-col gap-3">
              <h2 className="font-headline text-display-md-mobile lg:text-display-md text-light-on-surface text-balance">
                Two urgent realities separated by a coordination gap.
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                Edible food is discarded across commercial supply chains while community
                organizations work daily to secure reliable, safety-verified meals.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-4">
                <header className="flex items-center justify-between gap-3">
                  <span className="font-label text-label-md text-warning">
                    01 · Global Food Waste (UNEP, 2024)
                  </span>
                  <span
                    className="material-symbols-outlined text-warning text-title-lg"
                    aria-hidden="true"
                  >
                    delete_sweep
                  </span>
                </header>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  1.05 billion tonnes of food wasted globally in 2022.
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  According to the UNEP Food Waste Index Report (2024), food service, retail, and
                  households discard edible food when fast safety screening and pickup logistics are
                  unavailable before expiration windows close.
                </p>
              </article>

              <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-4">
                <header className="flex items-center justify-between gap-3">
                  <span className="font-label text-label-md text-light-primary">
                    02 · Global Food Insecurity (FAO, 2024)
                  </span>
                  <span
                    className="material-symbols-outlined text-light-primary text-title-lg"
                    aria-hidden="true"
                  >
                    volunteer_activism
                  </span>
                </header>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  ~733 million people faced hunger globally in 2023.
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  The FAO State of Food Security and Nutrition in the World (2024) underscores the
                  scale of food insecurity. Community kitchens need structured, transparent intake
                  systems rather than manual ad-hoc phone coordination.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* 3 & 4. Pakistan-Focused Mission & RescuePlate AI Solution */}
        <section id="mission" className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <div className="lg:col-span-5 flex flex-col gap-4">
              <span className="font-label text-label-md text-light-secondary">
                Pakistan-Focused Mission
              </span>
              <h2 className="font-headline text-display-md-mobile lg:text-display-md text-light-on-surface text-balance">
                Built for Pakistan, starting in Lahore.
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                Lahore&apos;s commercial kitchens, hotels, bakeries, and markets operate alongside
                established welfare kitchens and food banks. RescuePlate AI is engineered for local
                cuisine categories, ambient temperature constraints, and accountable neighborhood
                dispatch.
              </p>
            </div>

            <div className="lg:col-span-7 bg-light-primary text-light-on-primary rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-6">
              <div className="flex items-center justify-between gap-4">
                <span className="font-label text-label-md text-lime-accent">
                  The RescuePlate AI Solution
                </span>
                <span className="material-symbols-outlined text-lime-accent text-headline-md" aria-hidden="true">
                  eco
                </span>
              </div>
              <h3 className="font-headline text-headline-md text-light-on-primary text-balance">
                Intelligent, auditable food redistribution from kitchen to community table.
              </h3>
              <p className="font-body text-body-md text-light-on-primary/90 text-pretty">
                RescuePlate AI enforces deterministic safety screening, matches verified NGOs based
                on real capacity and cold-chain requirements, assigns available volunteers, and logs
                one-time token pickup and delivery proof before recording impact.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-light-on-primary/20">
                <div>
                  <p className="font-title text-title-md text-lime-accent">Lahore Pilot</p>
                  <p className="font-body text-body-sm text-light-on-primary/80">
                    Initial deployment city
                  </p>
                </div>
                <div>
                  <p className="font-title text-title-md text-lime-accent">7 AI Agents</p>
                  <p className="font-body text-body-sm text-light-on-primary/80">
                    Deterministic guardrails
                  </p>
                </div>
                <div>
                  <p className="font-title text-title-md text-lime-accent">4 Role Portals</p>
                  <p className="font-body text-body-sm text-light-on-primary/80">
                    Donor, NGO, Volunteer, Admin
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. How It Works */}
        <section
          id="how-it-works"
          className="bg-light-surface-container-low border-y border-light-outline-variant py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
              <div className="max-w-2xl flex flex-col gap-2">
                <span className="font-label text-label-md text-light-secondary">
                  End-to-End Workflow
                </span>
                <h2 className="font-headline text-display-md-mobile lg:text-display-md text-light-on-surface">
                  How a rescue mission unfolds
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenJourney}
                className="inline-flex items-center gap-1.5 font-label text-label-lg text-light-primary hover:underline self-start md:self-auto whitespace-nowrap shrink-0"
              >
                <span>Explore full 9-step journey</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span
                    className="material-symbols-outlined text-light-primary text-headline-md"
                    aria-hidden="true"
                  >
                    inventory_2
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                    STEP 01
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-light-on-surface">
                  Donor reports surplus
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Kitchen logs food type, quantity, preparation time, storage temperature, and
                  pickup window.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span
                    className="material-symbols-outlined text-light-secondary text-headline-md"
                    aria-hidden="true"
                  >
                    health_and_safety
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                    STEP 02
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-light-on-surface">
                  Safety rules &amp; matching
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Deterministic rules screen eligibility while Matching Agent ranks verified NGOs by
                  capacity.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span
                    className="material-symbols-outlined text-light-primary text-headline-md"
                    aria-hidden="true"
                  >
                    handshake
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                    STEP 03
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-light-on-surface">
                  NGO accepts &amp; dispatch
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Verified NGO claims full or partial allocation and opens pickup for registered
                  volunteers.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span
                    className="material-symbols-outlined text-light-secondary text-headline-md"
                    aria-hidden="true"
                  >
                    qr_code_scanner
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                    STEP 04
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-light-on-surface">
                  Verified delivery
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  One-time pickup token, recipient confirmation, and Verification Agent audit record
                  impact.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* 6. AI Agent Ecosystem */}
        <section id="technology" className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-16 lg:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div className="max-w-2xl flex flex-col gap-3">
              <span className="font-label text-label-md text-light-secondary">AI Architecture</span>
              <h2 className="font-headline text-display-md-mobile lg:text-display-md text-light-on-surface text-balance">
                Seven specialized AI agents, one Orchestrator.
              </h2>
              <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                Each agent performs a bounded responsibility backed by persisted run logs,
                deterministic safety checks, and human approval checkpoints.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('admin')}
              className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-lg text-light-primary hover:bg-light-surface-container-low whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              Admin Command Access
            </button>
          </div>

          <div className="mb-6 bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  account_tree
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Orchestrator Agent
                  </h3>
                  <span className="font-label text-label-md text-light-secondary">
                    · Central Layer
                  </span>
                </div>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Coordinates stateful transitions across all six specialist agents, persists run
                  records, and halts for human safety sign-off when deterministic flags trigger.
                </p>
              </div>
            </div>
            <span className="font-mono text-mono-md text-light-primary shrink-0">
              Gemini AI · FastAPI / LangGraph
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-light-primary text-title-lg"
                  aria-hidden="true"
                >
                  document_scanner
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">Detection Agent</h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Classifies surplus food descriptions and photos, highlights potential allergens, and
                identifies missing intake details for donor confirmation.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-light-primary text-title-lg"
                  aria-hidden="true"
                >
                  trending_up
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Forecasting Agent
                </h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Estimates supply and demand patterns strictly when sufficient historical database
                records exist, clearly labeled as estimates.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-light-secondary text-title-lg"
                  aria-hidden="true"
                >
                  verified_user
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">Safety Agent</h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Applies deterministic time, temperature, and expiry checks—escalating borderline
                submissions to human reviewers without auto-certifying safety.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-light-primary text-title-lg"
                  aria-hidden="true"
                >
                  join_inner
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">Matching Agent</h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Ranks only verified NGOs in the database with remaining intake capacity and
                compatible cold-chain storage.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-light-primary text-title-lg"
                  aria-hidden="true"
                >
                  route
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">Logistics Agent</h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Coordinates pickup timing, transport capacity matching, and volunteer courier
                availability without fabricating assignments.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-light-secondary text-title-lg"
                  aria-hidden="true"
                >
                  fact_check
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Verification Agent
                </h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Audits one-time pickup tokens, recipient quantity confirmations, and discrepancy notes
                before finalizing verified impact.
              </p>
            </article>
          </div>
        </section>

        {/* 7 & 8. Benefits for Donors & NGOs */}
        <section className="bg-light-surface-container-lowest border-y border-light-outline-variant py-16 lg:py-24">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
              <div className="lg:col-span-6">
                <ResilientImage
                  src="/src/assets/images/donor_bakery_1796296112067.jpg"
                  alt="Artisan bakery organizing fresh surplus loaves into clean crates for evening food rescue"
                  className="w-full h-80 object-cover rounded-lg border border-light-outline-variant"
                  fallbackLabel="Food Donor Portal"
                  fallbackIcon="bakery_dining"
                />
              </div>
              <div className="lg:col-span-6 flex flex-col gap-4">
                <span className="font-label text-label-md text-light-secondary">
                  For Food Donors
                </span>
                <h2 className="font-headline text-headline-lg text-light-on-surface">
                  Built for restaurants, hotels, bakeries, and supermarkets.
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  Report surplus with guided safety fields, save drafts, upload batch photos for AI
                  classification, and track every kilogram through pickup and verified delivery.
                </p>
                <ul className="flex flex-col gap-2.5 pt-2">
                  <li className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-light-secondary text-title-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      Multi-item surplus intake with draft saving and donor confirmation
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-light-secondary text-title-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      One-time pickup verification tokens preventing unauthorized handoffs
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-light-secondary text-title-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      Transparent separation of reported, accepted, collected, and verified kg
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
              <div className="lg:col-span-6 lg:order-2">
                <ResilientImage
                  src="/src/assets/images/ngo_distribution_1796296112077.jpg"
                  alt="Verified NGO staff and volunteers serving warm meals in a clean community kitchen in Pakistan"
                  className="w-full h-80 object-cover rounded-lg border border-light-outline-variant"
                  fallbackLabel="NGO Recipient Portal"
                  fallbackIcon="diversity_3"
                />
              </div>
              <div className="lg:col-span-6 lg:order-1 flex flex-col gap-4">
                <span className="font-label text-label-md text-light-secondary">
                  For NGOs &amp; Community Kitchens
                </span>
                <h2 className="font-headline text-headline-lg text-light-on-surface">
                  Predictable, safety-vetted food matched to your capacity.
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  Browse eligible donations, claim full or partial quantities within your capacity,
                  submit active food requests, and confirm actual quantities received.
                </p>
                <ul className="flex flex-col gap-2.5 pt-2">
                  <li className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-light-secondary text-title-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      Explainable AI match scores with Accept or Reject controls
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-light-secondary text-title-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      Partial quantity claiming with database-guarded allocation limits
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-light-secondary text-title-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      Discrepancy reporting and verified receipt records
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 9. Volunteer Network */}
        <section className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-16 lg:py-20">
          <div className="bg-light-surface-container border border-light-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center">
            <div className="lg:col-span-8 flex flex-col gap-3">
              <span className="font-label text-label-md text-light-primary">
                Volunteer Courier Network
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-surface">
                Mobile-first rescue missions on your schedule.
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-prose text-pretty">
                Register your transport type and carrying capacity, manage your availability,
                claim eligible pickups, verify one-time kitchen tokens, and upload delivery evidence.
              </p>
            </div>
            <div className="lg:col-span-4 flex lg:justify-end">
              <button
                type="button"
                onClick={() =>
                  currentUser ? onEnterWorkspace() : onOpenAuth('register', 'volunteer')
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg transition-colors duration-150 hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  directions_bike
                </span>
                <span>Join Volunteer Network</span>
              </button>
            </div>
          </div>
        </section>

        {/* 10. Verified Impact (Real Database Metrics Only — Zero Fabricated Data) */}
        <section
          id="impact"
          className="bg-light-surface-container-lowest border-y border-light-outline-variant py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-light-secondary">
                  Verified Impact
                </span>
                <h2 className="font-headline text-display-md-mobile lg:text-display-md text-light-on-surface">
                  Live database metrics
                </h2>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant max-w-md">
                {metrics && metrics.verifiedKg > 0
                  ? 'Populated strictly from verified delivery records.'
                  : 'No completed deliveries recorded yet — metrics update automatically as real partners verify rescues.'}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Verified Rescued
                </span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">
                  {metrics ? `${metrics.verifiedKg} kg` : '0 kg'}
                </span>
              </div>
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Verified Missions
                </span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">
                  {metrics ? metrics.verifiedMissions : 0}
                </span>
              </div>
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Verified Donors
                </span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">
                  {metrics ? metrics.activeDonors : 0}
                </span>
              </div>
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Verified NGOs
                </span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">
                  {metrics ? metrics.verifiedNgos : 0}
                </span>
              </div>
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Verified Volunteers
                </span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">
                  {metrics ? metrics.activeVolunteers : 0}
                </span>
              </div>
              <div className="bg-light-surface border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Active Cities
                </span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">
                  {metrics ? metrics.citiesServed : 0}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 11. Contact / Partnership Inquiry & FAQ */}
        <section id="contact" className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <div className="lg:col-span-6 flex flex-col gap-6">
              <div>
                <span className="font-label text-label-md text-light-secondary">
                  Frequently Asked Questions
                </span>
                <h2 className="font-headline text-headline-lg text-light-on-surface mt-1">
                  Operational transparency &amp; governance
                </h2>
              </div>

              <div className="divide-y divide-light-outline-variant border-y border-light-outline-variant">
                {FAQS.map((item, idx) => (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left font-title text-title-md text-light-on-surface"
                    >
                      <span>{item.q}</span>
                      <span className="material-symbols-outlined shrink-0 text-light-primary">
                        {openFaq === idx ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                    {openFaq === idx && (
                      <p className="mt-2 font-body text-body-sm text-light-on-surface-variant">
                        {item.a}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleInquirySubmit}
              className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4"
            >
              <div>
                <span className="font-label text-label-md text-light-secondary">
                  Contact &amp; Partnerships
                </span>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  Submit a Lahore pilot inquiry
                </h3>
              </div>

              {inqError && (
                <div className="p-3 rounded bg-light-error-container text-light-on-error-container text-body-sm">
                  {inqError}
                </div>
              )}
              {inqStatus && (
                <div className="p-3 rounded bg-success-container text-on-success-container text-body-sm">
                  {inqStatus}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    value={inqName}
                    onChange={(e) => setInqName(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={inqEmail}
                    onChange={(e) => setInqEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md mb-1">Organization</label>
                  <input
                    type="text"
                    value={inqOrg}
                    onChange={(e) => setInqOrg(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Inquiry Type</label>
                  <select
                    value={inqType}
                    onChange={(e) =>
                      setInqType(
                        e.target.value as
                          | 'donor_partnership'
                          | 'ngo_partnership'
                          | 'volunteer'
                          | 'general'
                      )
                    }
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
                  >
                    <option value="donor_partnership">Donor Partnership</option>
                    <option value="ngo_partnership">NGO / Community Kitchen</option>
                    <option value="volunteer">Volunteer Logistics</option>
                    <option value="general">General Contact</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">Phone (Optional)</label>
                <input
                  type="tel"
                  value={inqPhone}
                  onChange={(e) => setInqPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
                />
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">Message</label>
                <textarea
                  rows={3}
                  required
                  value={inqMessage}
                  onChange={(e) => setInqMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface text-body-md"
                />
              </div>

              <button
                type="submit"
                disabled={inqSubmitting}
                className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-60 self-start"
              >
                {inqSubmitting ? 'Submitting...' : 'Send Inquiry'}
              </button>
            </form>
          </div>
        </section>

        {/* Partner CTA */}
        <section className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg pb-16 lg:pb-24">
          <div className="bg-light-primary text-light-on-primary rounded-lg p-8 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl flex flex-col gap-3">
              <h2 className="font-headline text-display-md-mobile lg:text-display-md text-light-on-primary text-balance">
                Turn tonight&apos;s surplus into someone&apos;s next meal.
              </h2>
              <p className="font-body text-body-lg text-light-on-primary/85 text-pretty">
                Register your restaurant, bakery, hotel, or NGO in Lahore and start coordinating
                verified food rescues.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  currentUser ? onEnterWorkspace() : onOpenAuth('register', 'donor')
                }
                className="px-5 py-3 rounded bg-lime-accent text-deep-forest font-label text-label-lg hover:opacity-90 whitespace-nowrap shrink-0"
              >
                Donate Surplus Food
              </button>
              <button
                type="button"
                onClick={() =>
                  currentUser ? onEnterWorkspace() : onOpenAuth('register', 'ngo')
                }
                className="px-5 py-3 rounded border border-light-on-primary/30 text-light-on-primary font-label text-label-lg hover:bg-light-on-primary/10 whitespace-nowrap shrink-0"
              >
                Become a Partner
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-light-surface-container-lowest border-t border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <BrandMark size={24} />
              <span className="font-headline text-title-md text-light-on-surface">
                RescuePlate AI
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              From Surplus to Someone&apos;s Next Meal. Launching in Lahore, Pakistan.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface">Platform</span>
            <a href="#how-it-works" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface">
              How It Works
            </a>
            <a href="#technology" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface">
              Our AI Technology
            </a>
            <a href="#impact" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface">
              Our Impact
            </a>
            <a href="#contact" className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface">
              Contact &amp; FAQ
            </a>
          </div>

          <div className="flex flex-col gap-2 items-start">
            <span className="font-label text-label-md text-light-on-surface">Portals</span>
            <button
              type="button"
              onClick={() => onOpenAuth('register', 'donor')}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Become a Food Donor
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register', 'ngo')}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              NGO Partnerships
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register', 'volunteer')}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Volunteer Network
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login', 'donor')}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Partner Login
            </button>
          </div>

          <div className="flex flex-col gap-2 items-start">
            <span className="font-label text-label-md text-light-on-surface">Governance</span>
            <button
              type="button"
              onClick={() => setInfoTopic('safety')}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Food Safety Standards
            </button>
            <button
              type="button"
              onClick={() => setInfoTopic('privacy')}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setInfoTopic('terms')}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              Terms &amp; Conditions
            </button>
          </div>
        </div>
        <div className="border-t border-light-outline-variant py-5">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-2">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              © 2026 RescuePlate AI. All rights reserved.
            </span>
            <span className="font-mono text-mono-md text-light-on-surface-variant">
              Lahore, Pakistan
            </span>
          </div>
        </div>
      </footer>

      <InfoModal topic={infoTopic} onClose={() => setInfoTopic(null)} />
    </div>
  );
}
