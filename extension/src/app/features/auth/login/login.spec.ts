import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let router: Router;

  beforeEach(async () => {
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('enforces a 12-character minimum password only in register mode', () => {
    component.authModel.update((curr) => ({
      ...curr,
      email: 'photographer@example.com',
      password: 'short',
      fullName: '',
    }));
    expect(component.authForm().valid()).toBe(true);

    component.toggleMode();
    expect(component.isLoginMode()).toBe(false);
    expect(component.hasMinLengthError()).toBe(true);
    expect(component.authForm().valid()).toBe(false);

    component.authModel.update((curr) => ({ ...curr, password: 'a-strong-password-123' }));
    expect(component.authForm().valid()).toBe(true);
  });

  it('logs in via /api/v1/auth/login and stores the session', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.authModel.update((curr) => ({
      ...curr,
      email: '  photographer@example.com ',
      password: 'secret-password-123',
      fullName: '',
    }));
    component.onSubmit();

    const req = httpMock.expectOne(`${API_BASE_URL}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'photographer@example.com',
      password: 'secret-password-123',
    });

    req.flush({
      message: 'Login successful',
      token: 'jwt-token',
      user: { id: 'user-1', email: 'photographer@example.com' },
    });

    expect(authService.getToken()).toBe('jwt-token');
    expect(authService.currentUser()).toEqual({ id: 'user-1', email: 'photographer@example.com' });
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);
  });

  it('registers via /api/v1/auth/register and omits blank fullName', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.toggleMode();
    component.authModel.update((curr) => ({
      ...curr,
      email: 'new@example.com',
      password: 'very-strong-password-123',
      fullName: '   ',
      role: 'customer',
    }));
    component.onSubmit();

    const req = httpMock.expectOne(`${API_BASE_URL}/auth/register`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'new@example.com',
      password: 'very-strong-password-123',
      role: 'customer',
    });

    req.flush({
      message: 'User registered successfully',
      token: 'new-jwt-token',
      user: { id: 'user-2', email: 'new@example.com', role: 'customer' },
    });

    expect(authService.getToken()).toBe('new-jwt-token');
    expect(navigateSpy).toHaveBeenCalledWith(['/customer/events']);
  });

  it('registers a customer with mobile number', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.toggleMode();
    component.authModel.update((curr) => ({
      ...curr,
      email: '+91 98765 43210',
      password: 'very-strong-password-123',
      fullName: 'Priya',
      role: 'customer',
    }));
    component.onSubmit();

    const req = httpMock.expectOne(`${API_BASE_URL}/auth/register`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      phoneNumber: '+91 98765 43210',
      password: 'very-strong-password-123',
      fullName: 'Priya',
      role: 'customer',
    });

    req.flush({
      message: 'User registered successfully',
      token: 'phone-jwt-token',
      user: { id: 'user-3', phoneNumber: '919876543210', role: 'customer' },
    });

    expect(authService.getToken()).toBe('phone-jwt-token');
    expect(navigateSpy).toHaveBeenCalledWith(['/customer/events']);
  });

  it('surfaces validation detail message from the backend', () => {
    component.authModel.update((curr) => ({
      ...curr,
      email: 'user@example.com',
      password: 'wrong',
      fullName: '',
    }));
    component.onSubmit();

    const req = httpMock.expectOne(`${API_BASE_URL}/auth/login`);
    req.flush(
      { error: 'Invalid login data', details: [{ message: 'Password is required' }] },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(component.error()).toBe('Password is required');
    expect(component.isLoading()).toBe(false);
  });

  it('sends and verifies WhatsApp OTP to sign in a customer', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.setLoginMethod(true);
    component.otpModel.update((curr) => ({ ...curr, phoneNumber: '9876543210' }));
    component.sendOtp();

    const sendReq = httpMock.expectOne(`${API_BASE_URL}/auth/whatsapp/send-otp`);
    expect(sendReq.request.method).toBe('POST');
    expect(sendReq.request.body).toEqual({ phoneNumber: '9876543210' });
    sendReq.flush({
      message: 'OTP generated',
      phoneNumber: '9876543210',
      expiresIn: 300,
      resendIn: 30,
      delivered: false,
      devOtp: '654321',
    });

    expect(component.otpSent()).toBe(true);
    expect(component.devOtpHint()).toBe('654321');

    component.otpModel.update((curr) => ({ ...curr, otp: '654321' }));
    component.verifyOtp();

    const verifyReq = httpMock.expectOne(`${API_BASE_URL}/auth/whatsapp/verify-otp`);
    expect(verifyReq.request.method).toBe('POST');
    expect(verifyReq.request.body).toEqual({ phoneNumber: '9876543210', otp: '654321' });
    verifyReq.flush({
      message: 'WhatsApp OTP verified successfully',
      token: 'otp-customer-jwt',
      user: { id: 'cust-1', phoneNumber: '9876543210', role: 'customer' },
    });

    expect(authService.getToken()).toBe('otp-customer-jwt');
    expect(navigateSpy).toHaveBeenCalledWith(['/customer/events']);
  });
});
