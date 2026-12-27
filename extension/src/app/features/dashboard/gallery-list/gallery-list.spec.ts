import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { GalleryList } from './gallery-list';

describe('GalleryList', () => {
  let component: GalleryList;
  let fixture: ComponentFixture<GalleryList>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [GalleryList],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const authService = TestBed.inject(AuthService);
    authService.setToken('photographer-jwt');
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GalleryList);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await Promise.resolve();

    httpMock.expectOne(`${API_BASE_URL}/shoots`).flush([]);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('opens the side drawer, loads masters, and creates a new gallery', () => {
    component.openCreateDrawer();
    expect(component.isDrawerOpen()).toBe(true);

    httpMock.expectOne(`${API_BASE_URL}/clients`).flush([
      { id: 'c1', name: 'Ananya Kapoor', phoneNumber: '9876543210' },
    ]);
    httpMock.expectOne(`${API_BASE_URL}/events`).flush([
      {
        id: 'e1',
        clientId: 'c1',
        eventName: 'Reception',
        eventDate: '2027-01-10T00:00:00.000Z',
        eventContact: '9876543210',
        eventLocation: 'Chennai',
        services: ['CAMERA'],
      },
    ]);

    component.handleCreateGallery({
      clientId: 'c1',
      eventId: 'e1',
      clientName: 'Ananya Kapoor',
      title: 'Reception',
      pin: '1234',
      selectionLimit: 50,
      expiresAt: '2027-01-24T23:59:59.999Z',
    });

    const postReq = httpMock.expectOne(`${API_BASE_URL}/shoots`);
    expect(postReq.request.method).toBe('POST');
    postReq.flush({
      id: 'shoot-1',
      title: 'Reception',
      clientName: 'Ananya Kapoor',
      status: 'DRAFT',
      selectionLimit: 50,
      expiresAt: '2027-01-24T23:59:59.999Z',
    });

    expect(component.isDrawerOpen()).toBe(false);
    expect(component.galleries().length).toBe(1);
    expect(component.galleries()[0].title).toBe('Reception');
  });
});
