import type { MissionStatus, SafetyStatus, VerificationStatus } from '../types';

const MISSION_STATUS_META: Record<
  MissionStatus,
  { label: string; icon: string; textClass: string }
> = {
  CREATED: { label: 'Created', icon: 'fiber_new', textClass: 'text-info' },
  AWAITING_RECIPIENT: { label: 'Awaiting NGO', icon: 'hourglass_top', textClass: 'text-info' },
  AWAITING_APPROVAL: { label: 'Awaiting Approval', icon: 'gpp_maybe', textClass: 'text-warning' },
  ACCEPTED: { label: 'NGO Accepted', icon: 'handshake', textClass: 'text-light-secondary' },
  PICKUP_PENDING: { label: 'Pickup Pending', icon: 'schedule', textClass: 'text-warning' },
  PICKUP_ASSIGNED: { label: 'Volunteer Assigned', icon: 'directions_bike', textClass: 'text-info' },
  COLLECTED: { label: 'Collected', icon: 'local_shipping', textClass: 'text-light-secondary' },
  DELIVERED: { label: 'Delivered (Unverified)', icon: 'inventory', textClass: 'text-warning' },
  VERIFIED: { label: 'Verified Impact', icon: 'verified', textClass: 'text-success' },
  FAILED: { label: 'Failed', icon: 'error', textClass: 'text-light-error' },
  CANCELLED: { label: 'Cancelled', icon: 'cancel', textClass: 'text-light-on-surface-variant' },
};

const SAFETY_STATUS_META: Record<
  SafetyStatus,
  { label: string; icon: string; textClass: string }
> = {
  INFORMATION_REQUIRED: { label: 'Info Required', icon: 'edit_note', textClass: 'text-warning' },
  PENDING_REVIEW: { label: 'Pending Review', icon: 'hourglass_top', textClass: 'text-info' },
  ELIGIBLE: { label: 'Eligible', icon: 'check_circle', textClass: 'text-success' },
  REJECTED: { label: 'Rejected', icon: 'block', textClass: 'text-light-error' },
  EXPIRED: { label: 'Expired', icon: 'event_busy', textClass: 'text-light-error' },
  REQUIRES_HUMAN_REVIEW: { label: 'Human Safety Review', icon: 'gpp_maybe', textClass: 'text-warning' },
};

const ORG_VERIFICATION_META: Record<
  VerificationStatus,
  { label: string; icon: string; textClass: string }
> = {
  pending_verification: { label: 'Pending Verification', icon: 'pending', textClass: 'text-warning' },
  verified: { label: 'Verified', icon: 'verified_user', textClass: 'text-success' },
  rejected: { label: 'Verification Declined', icon: 'cancel', textClass: 'text-light-error' },
};

export function MissionStatusIndicator({ status }: { status: MissionStatus }) {
  const meta = MISSION_STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 font-label text-label-md whitespace-nowrap shrink-0 ${meta.textClass}`}>
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}

export function SafetyStatusIndicator({ status }: { status: SafetyStatus }) {
  const meta = SAFETY_STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 font-label text-label-md whitespace-nowrap shrink-0 ${meta.textClass}`}>
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}

export function OrgVerificationIndicator({ status }: { status: VerificationStatus }) {
  const meta = ORG_VERIFICATION_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 font-label text-label-md whitespace-nowrap shrink-0 ${meta.textClass}`}>
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}
