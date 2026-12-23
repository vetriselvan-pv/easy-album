import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { Payments } from './payments';

describe('Payments', () => {
  let component: Payments;
  let fixture: ComponentFixture<Payments>;
  let httpMock: HttpTestingController;

  const eventId = '507f1f77bcf86cd799439011';

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [Payments],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const authService = TestBed.inject(AuthService);
    authService.setToken('photographer-jwt');
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Payments);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await Promise.resolve();

    httpMock.expectOne(`${API_BASE_URL}/events`).flush([
      {
        id: eventId,
        clientId: 'client-1',
        eventName: 'Wedding',
        eventDate: '2027-01-10T00:00:00.000Z',
        eventContact: '9876543210',
        eventLocation: 'Chennai',
        feeAmount: 1000,
        services: ['CAMERA'],
      },
    ]);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('loads event by ID, records a payment of 200 on fee 1000, and displays balance 800', () => {
    component.loadEventPayments(eventId);
    const getReq = httpMock.expectOne(`${API_BASE_URL}/payments/events/${eventId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush({
      event: {
        id: eventId,
        eventName: 'Wedding',
        eventDate: '2027-01-10T00:00:00.000Z',
        eventLocation: 'Chennai',
        eventContact: '9876543210',
        clientId: 'client-1',
        clientName: 'Arun & Priya',
        feeAmount: 1000,
      },
      summary: {
        feeAmount: 1000,
        totalPaid: 0,
        pendingAmount: 1000,
        overpaidAmount: 0,
        paymentCount: 0,
        isFullyPaid: false,
      },
      payments: [],
    });

    component.paymentForm.setValue({
      amount: 200,
      cashMode: 'UPI',
      paymentDate: '2026-12-24',
      notes: 'Advance',
    });
    expect(component.projectedBalance()).toBe(800);

    component.submitPayment();
    const postReq = httpMock.expectOne(`${API_BASE_URL}/payments`);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      eventId,
      amount: 200,
      cashMode: 'UPI',
      paymentDate: '2026-12-24T00:00:00.000Z',
      notes: 'Advance',
    });

    postReq.flush({
      payment: {
        id: 'pay-1',
        eventId,
        clientId: 'client-1',
        amount: 200,
        cashMode: 'UPI',
        paymentDate: '2026-12-24T00:00:00.000Z',
        notes: 'Advance',
      },
      summary: {
        feeAmount: 1000,
        totalPaid: 200,
        pendingAmount: 800,
        overpaidAmount: 0,
        paymentCount: 1,
        isFullyPaid: false,
      },
    });

    fixture.detectChanges();
    expect(component.summary()?.totalPaid).toBe(200);
    expect(component.summary()?.pendingAmount).toBe(800);
    expect(component.payments().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('800.00');
  });
});
