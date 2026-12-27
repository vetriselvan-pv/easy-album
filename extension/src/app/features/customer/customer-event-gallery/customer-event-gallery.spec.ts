import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { CustomerEventGallery } from './customer-event-gallery';

describe('CustomerEventGallery', () => {
  let component: CustomerEventGallery;
  let fixture: ComponentFixture<CustomerEventGallery>;
  let httpMock: HttpTestingController;

  const eventId = '507f1f77bcf86cd799439055';

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CustomerEventGallery],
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

    const authService = TestBed.inject(AuthService);
    authService.setToken('customer-jwt');
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CustomerEventGallery);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne(`${API_BASE_URL}/customer/events/${eventId}/photos?page=1&limit=12`).flush({
      event: {
        id: eventId,
        eventName: 'Wedding',
        eventDate: '2027-01-26T00:00:00.000Z',
        clientName: 'Vetriselvan',
        status: 'SELECTION_OPEN',
        selectionLimit: 2,
      },
      page: 1,
      limit: 12,
      total: 2,
      hasMore: false,
      selectedPhotoIds: [],
      photos: [
        {
          id: 'p1',
          shootId: 's1',
          fileName: 'IMG_0001.jpg',
          contentType: 'image/jpeg',
          size: 100,
          url: 'https://r2.test/1.jpg',
          expiresIn: 300,
          selected: false,
        },
        {
          id: 'p2',
          shootId: 's1',
          fileName: 'IMG_0002.jpg',
          contentType: 'image/jpeg',
          size: 120,
          url: 'https://r2.test/2.jpg',
          expiresIn: 300,
          selected: false,
        },
      ],
    });
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('sends image fileName in the submission payload', () => {
    const [photo1, photo2] = component.photos();
    const clickEvent = new Event('click');

    component.toggleSelection(photo1, clickEvent);
    component.toggleSelection(photo2, clickEvent);
    expect(component.selectedCount()).toBe(2);

    component.confirmSubmit();

    const req = httpMock.expectOne(`${API_BASE_URL}/customer/events/${eventId}/submit`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      selections: [
        { photoId: 'p1', fileName: 'IMG_0001.jpg' },
        { photoId: 'p2', fileName: 'IMG_0002.jpg' },
      ],
    });

    req.flush({
      eventId,
      status: 'SELECTION_SUBMITTED',
      selectedCount: 2,
      fileNames: ['IMG_0001.jpg', 'IMG_0002.jpg'],
      submittedAt: '2026-12-21T00:00:00.000Z',
    });

    expect(component.submittedFileNames()).toEqual(['IMG_0001.jpg', 'IMG_0002.jpg']);
    expect(component.isSelectionOpen()).toBe(false);
  });
});
