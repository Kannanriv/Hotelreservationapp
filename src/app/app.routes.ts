import { adminAuthGuard } from './guards/admin-auth.guard';
import { AdminDashboardComponent } from './Pages/admin-dashboard/admin-dashboard.component';
import { AdminLoginComponent } from './Pages/admin-login/admin-login.component';
import { BookingHomeComponent } from './Pages/booking-home/booking-home.component';
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    component: BookingHomeComponent
  },
  {
    path: 'admin/login',
    component: AdminLoginComponent
  },
  {
    path: 'admin',
    canActivate: [adminAuthGuard],
    component: AdminDashboardComponent
  },
  {
    path: '**',
    redirectTo: ''
  }
];
