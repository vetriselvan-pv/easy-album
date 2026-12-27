import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { GalleryCreate } from './gallery-create';

describe('GalleryCreate', () => {
  let component: GalleryCreate;
  let fixture: ComponentFixture<GalleryCreate>;
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let router: Router;

  beforeEach(async () => {
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [GalleryCreate],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    authService.setToken('photographer-jwt');
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(GalleryCreate);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await Promise.resolve();

    httpMock.expectOne(`${API_BASE_URL}/clients`).flush([
      { id: 'c1', name: 'Arun & Priya', phoneNumber: '9876543210' },
      { id: 'c2', name: 'Meera & Karthik' },
    ]);
    httpMock.expectOne(`${API_BASE_URL}/events`).flush([
      {
        id: 'e1',
        clientId: 'c1',
        eventName: 'Reception',
        eventDate: '2026-12-30T00:00:00.000Z',
        eventContact: 'Arun',
        eventLocation: 'Chennai',
        services: ['CAMERA'],
      },
      {
        id: 'e2',
        clientId: 'c2',
        eventName: 'Engagement',
        eventDate: '2027-01-10T00:00:00.000Z',
        eventContact: 'Meera',
        eventLocation: 'Coimbatore',
        services: ['CANDID'],
      },
    ]);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('filters event options by selected client and resets eventId on client change', () => {
    component.createForm.controls.clientId.setValue('c1');
    component.onClientChange();
    expect(component.filteredEvents().map((e) => e.id)).toEqual(['e1']);

    component.createForm.controls.eventId.setValue('e1');
    component.createForm.controls.clientId.setValue('c2');
    component.onClientChange();

    expect(component.filteredEvents().map((e) => e.id)).toEqual(['e2']);
    expect(component.createForm.controls.eventId.value).toBe('');
  });

  it('submits clientId and eventId from the masters when creating a gallery', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.createForm.controls.clientId.setValue('c1');
    component.onClientChange();
    component.createForm.patchValue({
      eventId: 'e1',
      pin: '1234',
      selectionLimit: 50,
      expiresAt: '2027-02-01',
    });

    component.onSubmit();

    const req = httpMock.expectOne(`${API_BASE_URL}/shoots`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      clientId: 'c1',
      eventId: 'e1',
      clientName: 'Arun & Priya',
      title: 'Reception',
      pin: '1234',
      selectionLimit: 50,
      expiresAt: '2027-02-01T23:59:59.999Z',
    });

    req.flush({ id: 'shoot-1', status: 'DRAFT' });
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);
  });
});
