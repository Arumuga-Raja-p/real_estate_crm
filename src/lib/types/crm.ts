export type UserRole = 'admin' | 'sales_rep' | 'site_supervisor';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  avatar_url?: string | null;
  phone?: string | null;
  created_at: string;
  updated_at: string;
}

export type LeadStage =
  | 'New'
  | 'Contacted'
  | 'Site Visit'
  | 'Interested'
  | 'Negotiation'
  | 'Booked'
  | 'Lost';

export const LEAD_STAGES: LeadStage[] = [
  'New',
  'Contacted',
  'Site Visit',
  'Interested',
  'Negotiation',
  'Booked',
  'Lost',
];

export type LeadSource =
  | '99acres'
  | 'NoBroker'
  | 'Instagram'
  | 'YouTube'
  | 'Facebook'
  | 'Website';

export const LEAD_SOURCES: LeadSource[] = [
  '99acres',
  'NoBroker',
  'Instagram',
  'YouTube',
  'Facebook',
  'Website',
];

export interface Lead {
  id: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone: string;
  company?: string | null;
  client_notes?: string | null;
  budget_min: number;
  budget_max: number;
  preferred_type?: string | null;
  source: LeadSource;
  stage: LeadStage;
  assigned_to?: string | null;
  created_by?: string | null;
  last_contacted_at?: string | null;
  created_at: string;
  updated_at: string;
  assigned_profile?: Profile | null;
  latest_follow_up?: string | null;
}

export type ActivityType = 'Call' | 'Meeting' | 'Email' | 'WhatsApp' | 'Other' | 'Status Change' | 'Booking';
export const ACTIVITY_TYPES: ActivityType[] = ['Call', 'Meeting', 'Email', 'WhatsApp', 'Other'];

export type FollowUpStatus = 'Pending' | 'Completed' | 'Rescheduled' | 'Cancelled';

export interface LeadNote {
  id: string;
  lead_id: string;
  author_id?: string | null;
  note: string;
  follow_up_date?: string | null;
  is_completed?: boolean;
  activity_type?: ActivityType;
  follow_up_status?: FollowUpStatus | null;
  rescheduled_from_id?: string | null;
  created_at: string;
  updated_at?: string;
  author_profile?: Profile | null;
}

export type ProjectStatus = 'Planning' | 'Under Construction' | 'Ready to Move' | 'Sold Out';

export type ProjectType =
  | 'Apartment'
  | 'Villa'
  | 'Plot'
  | 'Penthouse'
  | 'Row House'
  | 'Commercial'
  | 'Studio'
  | 'Farm House'
  | 'Resale House'
  | 'Commercial Land'
  | 'Commercial Plot';

export const PROJECT_TYPES: ProjectType[] = [
  'Apartment',
  'Villa',
  'Plot',
  'Penthouse',
  'Row House',
  'Commercial',
  'Studio',
  'Farm House',
  'Resale House',
  'Commercial Land',
  'Commercial Plot',
];

export interface Project {
  id: string;
  name: string;
  location: string;
  city?: string;
  description?: string | null;
  property_type?: ProjectType | null;
  status: ProjectStatus;
  featured_image?: string | null;
  /** First day of the month buyers can move in (YYYY-MM-DD). */
  possession_date?: string | null;
  created_at: string;
  updated_at: string;
  buildings?: Building[];
}

export interface Building {
  id: string;
  project_id: string;
  name: string;
  total_floors: number;
  created_at: string;
  project?: Project;
  units?: PropertyUnit[];
}

export type UnitType = '1BHK' | '2BHK' | '3BHK' | '4BHK' | 'Penthouse' | 'Studio' | 'Villa' | 'Plot' | 'Resale';
export type UnitStatus = 'Available' | 'Booked';

export interface PropertyUnit {
  id: string;
  building_id: string;
  unit_number: string;
  type: UnitType;
  floor: number;
  area_sqft: number;
  price: number;
  status: UnitStatus;
  created_at: string;
  updated_at: string;
  building?: Building & { project?: Project };
}

export type BookingStatus = 'Confirmed' | 'Cancelled';

export interface Booking {
  id: string;
  lead_id: string;
  unit_id: string;
  booked_by?: string | null;
  booking_amount: number;
  booking_date: string;
  status: BookingStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  lead?: Lead;
  unit?: PropertyUnit;
  booked_by_profile?: Profile | null;
}

export interface DashboardMetrics {
  totalLeads: number;
  activeLeads: number;
  bookedLeads: number;
  totalRevenue: number;
  availableUnits: number;
  bookedUnits: number;
  followUpsToday: number;
  leadsByStage: Record<LeadStage, number>;
  recentBookings: Booking[];
  upcomingFollowUps: (LeadNote & { lead?: Lead })[];
}

export interface ClientStats {
  totalClients: number;
  activeLeads: number;
  convertedClients: number;
  pendingFollowUps: number;
}

export interface EmployeePerformance {
  profile: Profile;
  totalClients: number;
  newToday: number;
  newThisWeek: number;
  newThisMonth: number;
  contacted: number;
  interested: number;
  converted: number;
  lost: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
  conversionRate: number;
}

export interface CalendarEvent {
  id: string;
  kind: 'new_lead' | 'follow_up';
  date: string;
  lead: Lead;
  activityType?: ActivityType;
  followUpStatus?: FollowUpStatus | null;
  note?: string;
}
