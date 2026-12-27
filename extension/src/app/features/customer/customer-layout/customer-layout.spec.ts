import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { CustomerLayout } from './customer-layout';

describe('CustomerLayout', () => {
  let fixture: ComponentFixture<CustomerLayout>;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CustomerLayout],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();

    const authService = TestBed.inject(AuthService);
    authService.setToken('customer-jwt');
    fixture = TestBed.createComponent(CustomerLayout);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('shows only Gallery and Contact links in the customer navigation', () => {
    const links = Array.from(
      fixture.nativeElement.querySelectorAll('nav a .ea-nav-label') as NodeListOf<HTMLSpanElement>,
    ).map((el) => el.textContent?.trim());

    expect(links).toEqual(['Gallery', 'Contact']);
  });
});
