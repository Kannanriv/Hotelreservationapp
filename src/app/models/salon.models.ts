export type BookingStatus = 'confirmed' | 'checked-in' | 'completed' | 'cancelled';

export interface Service {
  id: string;
  name: string;
  category: 'Hair' | 'Skin' | 'Nails' | 'Bridal';
  duration: number;
  price: number;
  blurb: string;
  result: string;
  defaultSpecialistId: string;
  isActive: boolean;
}

export interface AddOn {
  id: string;
  name: string;
  duration: number;
  price: number;
  description: string;
}

export interface Specialist {
  id: string;
  name: string;
  role: string;
  focus: string;
  shift: string;
  experience: string;
  isAvailable: boolean;
  supportedServiceIds: string[];
}

export interface AvailabilitySlot {
  label: string;
  note: string;
  capacity: number;
  bookedCount: number;
  remaining: number;
  isBlocked: boolean;
  isAvailable: boolean;
}

export interface BookingDraft {
  serviceId: string;
  specialistId: string;
  date: string;
  time: string;
  guestName: string;
  email: string;
  phone: string;
  notes: string;
  addOnIds: string[];
}

export interface BookingRecord extends BookingDraft {
  id: string;
  reference: string;
  status: BookingStatus;
  serviceName: string;
  specialistName: string;
  addOnNames: string[];
  totalPrice: number;
  totalDuration: number;
  createdAt: string;
}

export interface CatalogResponse {
  services: Service[];
  addOns: AddOn[];
  specialists: Specialist[];
}

export interface DashboardMetrics {
  totalBookings: number;
  upcomingBookings: number;
  selectedDateBookings: number;
  selectedDateRevenue: number;
  activeServices: number;
  availableSpecialists: number;
}

export interface AdminSession {
  authenticated: boolean;
  username: string;
  expiresAt: string;
}

export interface AdminOverviewResponse extends CatalogResponse {
  bookings: BookingRecord[];
  availability: AvailabilitySlot[];
  metrics: DashboardMetrics;
}
