import { CurrencyPipe, DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, DestroyRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import {
  AdminOverviewResponse,
  AvailabilitySlot,
  BookingRecord,
  BookingStatus,
  DashboardMetrics,
  Service,
  Specialist
} from '../../models/salon.models';
import { SalonApiService } from '../../services/salon-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';

interface DateOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-admin-dashboard',
  imports: [FormsModule, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css'
})
export class AdminDashboardComponent {
  private readonly api = inject(SalonApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  readonly dateOptions = this.buildDateOptions();
  readonly statusOptions: BookingStatus[] = ['confirmed', 'checked-in', 'completed', 'cancelled'];

  selectedDate = this.dateOptions[1]?.value ?? this.dateOptions[0]?.value ?? '';
  metrics: DashboardMetrics | null = null;
  services: Service[] = [];
  specialists: Specialist[] = [];
  availability: AvailabilitySlot[] = [];
  bookings: BookingRecord[] = [];

  isLoading = true;
  busyKey = '';
  errorMessage = '';
  successMessage = '';

  constructor() {
    this.loadOverview();
  }

  get adminUsername(): string {
    return this.auth.session()?.username || 'admin';
  }

  selectDate(date: string): void {
    this.selectedDate = date;
    this.loadOverview();
  }

  changeBookingStatus(bookingId: string, status: BookingStatus): void {
    this.runAction(`booking:${bookingId}`, () => this.api.updateBookingStatus(bookingId, status), 'Booking status updated.');
  }

  toggleService(service: Service): void {
    this.runAction(
      `service:${service.id}`,
      () => this.api.updateService(service.id, { isActive: !service.isActive }),
      service.isActive ? 'Service hidden from guests.' : 'Service restored for guests.'
    );
  }

  toggleSpecialist(specialist: Specialist): void {
    this.runAction(
      `specialist:${specialist.id}`,
      () => this.api.updateSpecialist(specialist.id, { isAvailable: !specialist.isAvailable }),
      specialist.isAvailable ? 'Specialist marked off duty.' : 'Specialist marked available.'
    );
  }

  changeSlotCapacity(slot: AvailabilitySlot, delta: number): void {
    const nextCapacity = Math.max(1, slot.capacity + delta);
    if (nextCapacity === slot.capacity) {
      return;
    }

    this.runAction(
      `slot:${slot.label}:capacity`,
      () => this.api.updateAvailability({ date: this.selectedDate, time: slot.label, capacity: nextCapacity }),
      `Capacity updated for ${slot.label}.`
    );
  }

  toggleSlot(slot: AvailabilitySlot): void {
    this.runAction(
      `slot:${slot.label}:block`,
      () => this.api.updateAvailability({ date: this.selectedDate, time: slot.label, isBlocked: !slot.isBlocked }),
      slot.isBlocked ? `${slot.label} reopened for booking.` : `${slot.label} blocked from guest booking.`
    );
  }

  isBusy(key: string): boolean {
    return this.isLoading || this.busyKey === key;
  }

  logout(): void {
    this.auth
      .logout()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.router.navigate(['/admin/login']);
      });
  }

  private loadOverview(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.api
      .getAdminOverview(this.selectedDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (overview) => {
          this.applyOverview(overview);
          this.isLoading = false;
        },
        error: (error) => {
          this.isLoading = false;
          this.errorMessage = error?.error?.message || 'Unable to load the admin dashboard.';
        }
      });
  }

  private applyOverview(overview: AdminOverviewResponse): void {
    this.metrics = overview.metrics;
    this.services = overview.services;
    this.specialists = overview.specialists;
    this.availability = overview.availability;
    this.bookings = overview.bookings;
  }

  private runAction<T>(key: string, requestFactory: () => Observable<T>, successMessage: string): void {
    this.busyKey = key;
    this.errorMessage = '';
    this.successMessage = '';

    requestFactory()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyKey = '';
          this.successMessage = successMessage;
          this.loadOverview();
        },
        error: (error) => {
          this.busyKey = '';
          this.errorMessage = error?.error?.message || 'Unable to complete that admin action.';
        }
      });
  }

  private buildDateOptions(): DateOption[] {
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() + index);

      return {
        value: this.toLocalDateString(date),
        label: new Intl.DateTimeFormat('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric'
        }).format(date)
      };
    });
  }

  private toLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
