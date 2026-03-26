import { Routes } from '@angular/router';
import { Calculator } from './pages/calculator/calculator';

export const routes: Routes = [
{
  path: 'calculator',
  component: Calculator
},
{
  path: '**',
  redirectTo: 'calculator'
}
];
