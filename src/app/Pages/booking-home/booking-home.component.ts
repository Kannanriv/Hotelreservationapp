import { CurrencyPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, DestroyRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AddOn,
  AvailabilitySlot,
  BookingDraft,
  BookingRecord,
  CatalogResponse,
  Service,
  Specialist
} from '../../models/salon.models';
import { SalonApiService } from '../../services/salon-api.service';

interface DateOption {
  value: string;
  label: string;
}

interface ExperienceStep {
  step: string;
  title: string;
  description: string;
}

interface Testimonial {
  quote: string;
  name: string;
  detail: string;
}

@Component({
  selector: 'app-booking-home',
  imports: [FormsModule, CurrencyPipe, RouterLink],
  templateUrl: './booking-home.component.html',
  styleUrl: './booking-home.component.css'
})
export class BookingHomeComponent {
  private readonly api = inject(SalonApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly brandName = 'Veloura Beauty Atelier';
  readonly dateOptions = this.buildDateOptions();
  readonly stats = [
    { value: '4.9/5', label: 'guest rating' },
    { value: 'Real-time', label: 'booking availability' },
    { value: 'Admin synced', label: 'service and staff status' }
  ];
  readonly moodTags = [
    'Private consultation on arrival',
    'Evening glam and bridal preparation',
    'Live availability backed by the booking desk'
  ];
  readonly experienceSteps: ExperienceStep[] = [
    {
      step: '01',
      title: 'Choose the ritual',
      description: 'Hair, skin, nails, and bridal services are loaded from the backend and kept in sync with admin.'
    },
    {
      step: '02',
      title: 'See true availability',
      description: 'Time slots reflect the live booking count, blocked sessions, and current specialist availability.'
    },
    {
      step: '03',
      title: 'Confirm in one flow',
      description: 'Your appointment, add-ons, and contact notes are stored immediately for the salon team to review.'
    }
  ];
  readonly testimonials: Testimonial[] = [
    {
      quote: 'I could see which slots were genuinely open and book without calling the salon.',
      name: 'Rhea M.',
      detail: 'Booked a glow facial with add-on mask'
    },
    {
      quote: 'The app still felt premium, but now it actually saves the appointment details.',
      name: 'Dana K.',
      detail: 'Recurring haircut guest'
    },
    {
      quote: 'The admin team blocked bridal slots and the app reflected that instantly.',
      name: 'Anika S.',
      detail: 'Bridal preview client'
    }
  ];

  catalog: CatalogResponse = {
    services: [],
    addOns: [],
    specialists: []
  };

  availability: AvailabilitySlot[] = [];
  booking: BookingDraft = {
    serviceId: '',
    specialistId: '',
    date: this.dateOptions[1]?.value ?? this.dateOptions[0]?.value ?? '',
    time: '',
    guestName: '',
    email: '',
    phone: '',
    notes: '',
    addOnIds: ['glow-mask']
  };

  confirmation: BookingRecord | null = null;
  isLoadingCatalog = true;
  isLoadingAvailability = false;
  isSubmitting = false;
  errorMessage = '';

  constructor() {
    this.loadCatalog();
  }

  get services(): Service[] {
    return this.catalog.services.filter((service) => service.isActive);
  }

  get selectedService(): Service | undefined {
    return this.services.find((service) => service.id === this.booking.serviceId) ?? this.services[0];
  }

  get specialists(): Specialist[] {
    const service = this.selectedService;
    if (!service) {
      return [];
    }

    return this.catalog.specialists.filter((specialist) => {
      return specialist.isAvailable && specialist.supportedServiceIds.includes(service.id);
    });
  }

  get selectedSpecialist(): Specialist | undefined {
    return this.specialists.find((specialist) => specialist.id === this.booking.specialistId) ?? this.specialists[0];
  }

  get selectedAddOns(): AddOn[] {
    return this.catalog.addOns.filter((addOn) => this.booking.addOnIds.includes(addOn.id));
  }

  get addOnTotal(): number {
    return this.selectedAddOns.reduce((sum, addOn) => sum + addOn.price, 0);
  }

  get totalPrice(): number {
    return (this.selectedService?.price ?? 0) + this.addOnTotal;
  }

  get totalDuration(): number {
    return (this.selectedService?.duration ?? 0) + this.selectedAddOns.reduce((sum, addOn) => sum + addOn.duration, 0);
  }

  get selectedDateLabel(): string {
    return this.dateOptions.find((date) => date.value === this.booking.date)?.label ?? 'Select a preferred day';
  }

  get canSubmit(): boolean {
    return Boolean(
      this.selectedService &&
        this.selectedSpecialist &&
        this.booking.time &&
        this.booking.guestName.trim() &&
        this.booking.email.trim() &&
        this.booking.phone.trim() &&
        this.availability.some((slot) => slot.label === this.booking.time && slot.isAvailable)
    );
  }

  get guestFirstName(): string {
    const [firstName = 'Guest'] = this.booking.guestName.trim().split(/\s+/);
    return firstName;
  }

  selectService(serviceId: string): void {
    this.booking.serviceId = serviceId;
    this.confirmation = null;
    this.ensureSpecialistSelection();
  }

  selectDate(date: string): void {
    this.booking.date = date;
    this.confirmation = null;
    this.loadAvailability();
  }

  selectTime(time: string): void {
    this.booking.time = time;
    this.confirmation = null;
  }

  toggleAddOn(addOnId: string): void {
    this.booking.addOnIds = this.booking.addOnIds.includes(addOnId)
      ? this.booking.addOnIds.filter((id) => id !== addOnId)
      : [...this.booking.addOnIds, addOnId];
    this.confirmation = null;
  }

  confirmBooking(): void {
    if (!this.canSubmit || this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.api
      .createBooking(this.booking)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (booking) => {
          this.confirmation = booking;
          this.isSubmitting = false;
          this.loadAvailability();
        },
        error: (error) => {
          this.isSubmitting = false;
          this.errorMessage = error?.error?.message || 'Unable to save the booking right now.';
        }
      });
  }

  private loadCatalog(): void {
    this.isLoadingCatalog = true;
    this.errorMessage = '';

    this.api
      .getCatalog()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (catalog) => {
          this.catalog = catalog;
          this.isLoadingCatalog = false;
          this.ensureDefaultService();
          this.ensureSpecialistSelection();
          this.loadAvailability();
        },
        error: (error) => {
          this.isLoadingCatalog = false;
          this.errorMessage = error?.error?.message || 'Unable to load salon services.';
        }
      });
  }

  private ensureDefaultService(): void {
    if (!this.selectedService && this.services.length > 0) {
      this.booking.serviceId = this.services[0].id;
    }
  }

  private ensureSpecialistSelection(): void {
    const preferredSpecialistId = this.selectedService?.defaultSpecialistId;
    const preferredSpecialist = this.specialists.find((specialist) => specialist.id === preferredSpecialistId);
    const currentSpecialist = this.specialists.find((specialist) => specialist.id === this.booking.specialistId);

    if (currentSpecialist) {
      return;
    }

    this.booking.specialistId = preferredSpecialist?.id ?? this.specialists[0]?.id ?? '';
  }

  private loadAvailability(): void {
    if (!this.booking.date) {
      return;
    }

    this.isLoadingAvailability = true;

    this.api
      .getAvailability(this.booking.date)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (availability) => {
          this.availability = availability;
          this.isLoadingAvailability = false;

          const selectedSlot = availability.find(
            (slot) => slot.label === this.booking.time && slot.isAvailable
          );

          if (!selectedSlot) {
            this.booking.time = availability.find((slot) => slot.isAvailable)?.label ?? '';
          }
        },
        error: (error) => {
          this.isLoadingAvailability = false;
          this.errorMessage = error?.error?.message || 'Unable to load time slots.';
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
