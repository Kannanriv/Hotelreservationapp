import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, DestroyRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminAuthService } from '../../services/admin-auth.service';

@Component({
  selector: 'app-admin-login',
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-login.component.html',
  styleUrl: './admin-login.component.css'
})
export class AdminLoginComponent {
  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  username = 'admin';
  password = '';
  errorMessage = '';

  constructor() {
    this.auth
      .checkSession()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((session) => {
        if (session?.authenticated) {
          void this.router.navigateByUrl(this.redirectUrl);
        }
      });
  }

  get isSubmitting(): boolean {
    return this.auth.isLoading();
  }

  submit(): void {
    this.errorMessage = '';

    this.auth
      .login(this.username.trim(), this.password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          void this.router.navigateByUrl(this.redirectUrl);
        },
        error: (error) => {
          this.errorMessage = error?.error?.message || 'Unable to sign in with those credentials.';
        }
      });
  }

  private get redirectUrl(): string {
    return this.route.snapshot.queryParamMap.get('redirectTo') || '/admin';
  }
}
