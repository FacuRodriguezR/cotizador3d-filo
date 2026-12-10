import { Routes } from '@angular/router';
import { Calculator } from './pages/calculator/calculator';

export const routes: Routes = [
{
  path: 'calculator',
  component: Calculator
},
{
  path: 'admin',
  loadComponent: () => import('./pages/admin/admin').then((m) => m.Admin)
},
{
  path: '**',
  redirectTo: 'calculator'
}
];
