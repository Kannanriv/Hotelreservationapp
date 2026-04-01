import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router, UrlTree } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { AdminSession } from '../models/salon.models';

@Injectable({
  providedIn: 'root'
})
export class AdminAuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiBase = '/api/admin';

  readonly session = signal<AdminSession | null>(null);
  readonly hasCheckedSession = signal(false);
  readonly isLoading = signal(false);

  checkSession(force = false): Observable<AdminSession | null> {
    if (this.hasCheckedSession() && !force) {
      return of(this.session());
    }

    this.isLoading.set(true);

    return this.http.get<AdminSession | { authenticated: false }>(`${this.apiBase}/session`).pipe(
      map((response) => ('authenticated' in response && response.authenticated ? (response as AdminSession) : null)),
      tap((session) => {
        this.session.set(session);
        this.hasCheckedSession.set(true);
        this.isLoading.set(false);
      }),
      catchError(() => {
        this.session.set(null);
        this.hasCheckedSession.set(true);
        this.isLoading.set(false);
        return of(null);
      })
    );
  }

  login(username: string, password: string): Observable<AdminSession> {
    this.isLoading.set(true);

    return this.http.post<AdminSession>(`${this.apiBase}/login`, { username, password }).pipe(
      tap((session) => {
        this.session.set(session);
        this.hasCheckedSession.set(true);
        this.isLoading.set(false);
      }),
      catchError((error) => {
        this.isLoading.set(false);
        return throwError(() => error);
      })
    );
  }

  logout(): Observable<void> {
    this.isLoading.set(true);

    return this.http.post<void>(`${this.apiBase}/logout`, {}).pipe(
      tap(() => {
        this.session.set(null);
        this.hasCheckedSession.set(true);
        this.isLoading.set(false);
      }),
      catchError(() => {
        this.session.set(null);
        this.hasCheckedSession.set(true);
        this.isLoading.set(false);
        return of(void 0);
      })
    );
  }

  requireSession(redirectUrl: string): Observable<boolean | UrlTree> {
    return this.checkSession().pipe(
      map((session) => {
        if (session?.authenticated) {
          return true;
        }

        return this.router.createUrlTree(['/admin/login'], {
          queryParams: { redirectTo: redirectUrl }
        });
      })
    );
  }
}
