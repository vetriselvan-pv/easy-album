import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { Events } from './events';

describe('Events', () => {
  let component: Events;
  let fixture: ComponentFixture<Events>;
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [Events],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    authService.setToken('photographer-jwt');
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Events);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await Promise.resolve();

    httpMock.expectOne(`${API_BASE_URL}/clients`).flush([
      {
        id: 'client-1',
        name: 'Arun & Priya',
        phoneNumber: '+91 98765 43210',
        address: 'Chennai',
      },
    ]);
    httpMock.expectOne(`${API_BASE_URL}/events`).flush([]);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('pre-populates primary phone number when a client is selected', () => {
    component.onClientSelected({ target: { value: 'client-1' } } as unknown as Event);
    expect(component.eventForm.controls.eventContact.value).toBe('+91 98765 43210');

    component.onClientSelected({ target: { value: '' } } as unknown as Event);
    expect(component.eventForm.controls.eventContact.value).toBe('');
  });

  it('creates an event with selected coverage checkboxes, alternative phone, and notes', () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);
    const dateStr = futureDate.toISOString().slice(0, 10);

    component.eventForm.setValue({
      clientId: 'client-1',
      eventName: 'Reception',
      eventDate: dateStr,
      eventContact: '+91 98765 43210',
      alternatePhone: '+91 91234 56789',
      feeAmount: 1000,
      eventLocation: 'Taj Coromandel',
      notes: 'Stage lighting arrives at 5pm',
    });

    const checkEvent = (checked: boolean) => ({ target: { checked } }) as unknown as Event;
    component.toggleService('CAMERA', checkEvent(true));
    component.toggleService('CANDID', checkEvent(true));
    component.toggleService('DRONE', checkEvent(true));
    component.toggleService('VIDEO', checkEvent(true));
    component.toggleService('DRONE', checkEvent(false));

    component.onSubmit();

    const req = httpMock.expectOne(`${API_BASE_URL}/events`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer photographer-jwt');
    expect(req.request.body).toEqual({
      clientId: 'client-1',
      eventName: 'Reception',
      eventDate: `${dateStr}T00:00:00.000Z`,
      eventContact: '+91 98765 43210',
      alternatePhone: '+91 91234 56789',
      feeAmount: 1000,
      eventLocation: 'Taj Coromandel',
      services: ['CAMERA', 'CANDID', 'VIDEO'],
      notes: 'Stage lighting arrives at 5pm',
    });

    req.flush({
      id: 'event-1',
      ...req.request.body,
      client: { id: 'client-1', name: 'Arun & Priya', phoneNumber: '+91 98765 43210', address: 'Chennai' },
    });

    expect(component.events().length).toBe(1);
    expect(component.events()[0].services).toEqual(['CAMERA', 'CANDID', 'VIDEO']);
    expect(component.events()[0].alternatePhone).toBe('+91 91234 56789');
  });
});
