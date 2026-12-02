export type MembershipTier = 'Gold' | 'Platinum' | 'VIP';

export type AppTab = 'home' | 'pass' | 'recovery' | 'guests' | 'staff';

export interface MemberProfile {
  id: string;
  full_name: string;
  phone: string;
  membership_id: string;
  tier: MembershipTier;
  renewal_date: string;
  member_since?: string;
  is_demo?: boolean;
}

export interface GymStatus {
  id: number;
  branch_name: string;
  is_open: boolean;
  operating_hours: string;
  current_capacity: number;
  max_capacity: number;
  updated_at: string;
}

export type GuestPassStatus = 'active' | 'redeemed' | 'expired';

export interface GuestPass {
  id: string;
  member_id: string;
  member_name: string;
  guest_name: string;
  guest_phone: string;
  pass_code: string;
  tier_at_issue: MembershipTier;
  status: GuestPassStatus;
  expires_at: string;
  created_at: string;
}

export type RecoveryFacility = 'sauna' | 'steam' | 'jacuzzi';

export type RecoveryBookingStatus = 'confirmed' | 'checked_in' | 'cancelled';

export interface RecoveryBooking {
  id: string;
  member_id: string;
  member_name: string;
  facility: RecoveryFacility;
  booking_date: string; // YYYY-MM-DD
  time_slot: string; // e.g. "18:00"
  booking_code: string; // FIB-REC-XXXX
  status: RecoveryBookingStatus;
  created_at: string;
}

export type ScanPassType = 'member' | 'guest' | 'recovery' | 'unknown';

export interface ScanRecord {
  id: string;
  code: string;
  passType: ScanPassType;
  valid: boolean;
  title: string;
  subtitle: string;
  detail: string;
  timestamp: string;
}

export interface ActiveSession {
  id: string;
  pass_code: string;
  holder_name: string;
  session_type: 'member' | 'guest' | 'recovery';
  checked_in_at: string;
  expires_at: string;
}
