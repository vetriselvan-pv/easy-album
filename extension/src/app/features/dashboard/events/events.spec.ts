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
    sessionStorage.clear();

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
    sessionStorage.clear();
  });

  it('opens the add event drawer and creates an event with coverage, fee, and alternative phone', () => {
    component.openCreateDrawer();
    expect(component.isDrawerOpen()).toBe(true);

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);
    const dateStr = futureDate.toISOString().slice(0, 10);

    component.handleSaveEvent({
      editingEventId: null,
      clientId: 'client-1',
      eventName: 'Reception',
      eventDate: dateStr,
      eventContact: '+91 98765 43210',
      alternatePhone: '+91 91234 56789',
      feeAmount: 1000,
      eventLocation: 'Taj Coromandel',
      services: ['CAMERA', 'CANDID', 'VIDEO'],
      notes: 'Stage lighting arrives at 5pm',
    });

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

    expect(component.isDrawerOpen()).toBe(false);
    expect(component.events().length).toBe(1);
    expect(component.filteredEvents().length).toBe(1);

    component.searchQuery.set('does-not-match');
    expect(component.filteredEvents().length).toBe(0);

    component.searchQuery.set('event-1');
    expect(component.filteredEvents().length).toBe(1);
  });
});
