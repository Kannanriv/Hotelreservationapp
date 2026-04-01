import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminOverviewResponse,
  AvailabilitySlot,
  BookingDraft,
  BookingRecord,
  BookingStatus,
  CatalogResponse,
  Service,
  Specialist
} from '../models/salon.models';

@Injectable({
  providedIn: 'root'
})
export class SalonApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = '/api';

  getCatalog(): Observable<CatalogResponse> {
    return this.http.get<CatalogResponse>(`${this.apiBase}/catalog`);
  }

  getAvailability(date: string): Observable<AvailabilitySlot[]> {
    return this.http.get<AvailabilitySlot[]>(`${this.apiBase}/availability`, {
      params: { date }
    });
  }

  createBooking(payload: BookingDraft): Observable<BookingRecord> {
    return this.http.post<BookingRecord>(`${this.apiBase}/bookings`, payload);
  }

  getAdminOverview(date: string): Observable<AdminOverviewResponse> {
    return this.http.get<AdminOverviewResponse>(`${this.apiBase}/admin/overview`, {
      params: { date }
    });
  }

  updateBookingStatus(id: string, status: BookingStatus): Observable<BookingRecord> {
    return this.http.patch<BookingRecord>(`${this.apiBase}/admin/bookings/${id}`, { status });
  }

  updateService(id: string, changes: Partial<Pick<Service, 'isActive'>>): Observable<Service> {
    return this.http.patch<Service>(`${this.apiBase}/admin/services/${id}`, changes);
  }

  updateSpecialist(
    id: string,
    changes: Partial<Pick<Specialist, 'isAvailable'>>
  ): Observable<Specialist> {
    return this.http.patch<Specialist>(`${this.apiBase}/admin/specialists/${id}`, changes);
  }

  updateAvailability(payload: {
    date: string;
    time: string;
    capacity?: number;
    isBlocked?: boolean;
    note?: string;
  }): Observable<AvailabilitySlot> {
    return this.http.patch<AvailabilitySlot>(`${this.apiBase}/admin/availability`, payload);
  }
}
