import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { EventPhotos } from './event-photos';

describe('EventPhotos', () => {
  let component: EventPhotos;
  let fixture: ComponentFixture<EventPhotos>;
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const eventId = '507f1f77bcf86cd799439055';

  beforeEach(async () => {
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [EventPhotos],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ eventId }) },
          },
        },
      ],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    authService.setToken('photographer-jwt');
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EventPhotos);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await Promise.resolve();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('loads page 1 and appends page 2 with infinite-scroll pagination', () => {
    const req1 = httpMock.expectOne(`${API_BASE_URL}/photos/events/${eventId}?page=1&limit=12`);
    expect(req1.request.method).toBe('GET');
    expect(req1.request.headers.get('Authorization')).toBe('Bearer photographer-jwt');
    req1.flush({
      event: { id: eventId, eventName: 'Reception', eventDate: '2026-12-30T00:00:00.000Z', clientName: 'Arun & Priya' },
      page: 1,
      limit: 12,
      total: 2,
      hasMore: true,
      photos: [
        {
          id: 'p1',
          shootId: 's1',
          fileName: 'one.jpg',
          contentType: 'image/jpeg',
          size: 100,
          url: 'https://r2.test/one.jpg',
          expiresIn: 300,
        },
      ],
    });

    expect(component.photos().map((p) => p.id)).toEqual(['p1']);
    expect(component.hasMore()).toBe(true);

    component.loadNextPage();
    // Guard against duplicate in-flight page requests
    component.loadNextPage();

    const req2 = httpMock.expectOne(`${API_BASE_URL}/photos/events/${eventId}?page=2&limit=12`);
    req2.flush({
      event: { id: eventId, eventName: 'Reception', eventDate: '2026-12-30T00:00:00.000Z', clientName: 'Arun & Priya' },
      page: 2,
      limit: 12,
      total: 2,
      hasMore: false,
      photos: [
        {
          id: 'p1',
          shootId: 's1',
          fileName: 'one.jpg',
          contentType: 'image/jpeg',
          size: 100,
          url: 'https://r2.test/one.jpg',
          expiresIn: 300,
        },
        {
          id: 'p2',
          shootId: 's1',
          fileName: 'two.jpg',
          contentType: 'image/jpeg',
          size: 120,
          url: 'https://r2.test/two.jpg',
          expiresIn: 300,
        },
      ],
    });

    expect(component.photos().map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(component.hasMore()).toBe(false);

    fixture.detectChanges();
    const images = fixture.nativeElement.querySelectorAll('img') as NodeListOf<HTMLImageElement>;
    expect(images.length).toBe(2);
    expect(images[0].getAttribute('src')).toBe('https://r2.test/one.jpg');
    expect(images[1].getAttribute('src')).toBe('https://r2.test/two.jpg');

    // Stops requesting once hasMore is false
    component.loadNextPage();
    httpMock.expectNone(`${API_BASE_URL}/photos/events/${eventId}?page=3&limit=12`);
  });
});
