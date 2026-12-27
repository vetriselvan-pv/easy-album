import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { Router } from '@angular/router';
import { PhotoUpload } from './photo-upload';

describe('PhotoUpload', () => {
  let component: PhotoUpload;
  let fixture: ComponentFixture<PhotoUpload>;
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let router: Router;

  const shootId = '507f1f77bcf86cd799439011';

  beforeEach(async () => {
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [PhotoUpload],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ galleryId: shootId }) },
          },
        },
      ],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    authService.setToken('photographer-jwt');
    router = TestBed.inject(Router);
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PhotoUpload);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
    expect(component.galleryId()).toBe(shootId);
  });

  it('requests presign access, uploads directly to R2 without JWT, and confirms upload', async () => {
    const file = new File(['image-bytes'], 'portrait.jpg', { type: 'image/jpeg' });
    component['addFiles']([file]);

    const uploadPromise = component.uploadAll();
    await Promise.resolve();

    // Step 1: Backend presign access request
    const presignReq = httpMock.expectOne(`${API_BASE_URL}/photos/shoots/${shootId}/presign`);
    expect(presignReq.request.method).toBe('POST');
    expect(presignReq.request.headers.get('Authorization')).toBe('Bearer photographer-jwt');
    expect(presignReq.request.body).toEqual({
      files: [{ fileName: 'portrait.jpg', contentType: 'image/jpeg', size: file.size }],
    });

    const presignedUrl = 'https://acct.r2.cloudflarestorage.com/bucket/shoots/123/originals/abc.jpg?X-Amz-Signature=sig';
    presignReq.flush({
      uploads: [
        {
          photoId: 'photo-1',
          fileName: 'portrait.jpg',
          method: 'PUT',
          url: presignedUrl,
          headers: { 'Content-Type': 'image/jpeg' },
          size: file.size,
          expiresIn: 600,
        },
      ],
    });

    // Step 2: Direct PUT to Cloudflare R2 without backend Authorization header
    await Promise.resolve();
    const r2Req = httpMock.expectOne(presignedUrl);
    expect(r2Req.request.method).toBe('PUT');
    expect(r2Req.request.headers.get('Content-Type')).toBe('image/jpeg');
    expect(r2Req.request.headers.has('Authorization')).toBe(false);
    expect(r2Req.request.body).toBe(file);
    r2Req.flush('');

    // Step 3: Backend confirmation request
    await Promise.resolve();
    const confirmReq = httpMock.expectOne(`${API_BASE_URL}/photos/shoots/${shootId}/photo-1/confirm`);
    expect(confirmReq.request.method).toBe('POST');
    expect(confirmReq.request.headers.get('Authorization')).toBe('Bearer photographer-jwt');
    confirmReq.flush({ photoId: 'photo-1', status: 'UPLOADED' });

    await uploadPromise;

    expect(component.files()[0].status).toBe('success');
    expect(component.files()[0].progress).toBe(100);
    expect(component.successfulUploads()).toBe(1);
  });

  it('rejects unsupported file types without calling the API', async () => {
    const file = new File(['gif-bytes'], 'anim.gif', { type: 'image/gif' });
    component['addFiles']([file]);

    expect(component.files()[0].status).toBe('error');
    expect(component.files()[0].errorMsg).toMatch(/Unsupported image type/);

    await component.uploadAll();
    httpMock.expectNone(`${API_BASE_URL}/photos/shoots/${shootId}/presign`);
  });

  it('stops before calling R2 when presign access is denied', async () => {
    const file = new File(['image-bytes'], 'portrait.jpg', { type: 'image/jpeg' });
    component['addFiles']([file]);

    const uploadPromise = component.uploadAll();
    await Promise.resolve();

    const presignReq = httpMock.expectOne(`${API_BASE_URL}/photos/shoots/${shootId}/presign`);
    presignReq.flush(
      { error: 'Uploads are only allowed while a shoot is in DRAFT' },
      { status: 409, statusText: 'Conflict' },
    );

    await uploadPromise;

    expect(component.batchError()).toBe('Uploads are only allowed while a shoot is in DRAFT');
    expect(component.files()[0].status).toBe('error');
    expect(component.files()[0].errorMsg).toBe('Uploads are only allowed while a shoot is in DRAFT');
  });

  it('logs out, redirects to /login, and surfaces JWT error message on 401 from presign', async () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const file = new File(['image-bytes'], 'portrait.jpg', { type: 'image/jpeg' });
    component['addFiles']([file]);

    const uploadPromise = component.uploadAll();
    await Promise.resolve();

    const presignReq = httpMock.expectOne(`${API_BASE_URL}/photos/shoots/${shootId}/presign`);
    presignReq.flush(
      { error: 'Unauthorized', message: 'Authorization token is invalid: invalid signature' },
      { status: 401, statusText: 'Unauthorized' },
    );

    await uploadPromise;

    expect(component.batchError()).toBe('Authorization token is invalid: invalid signature');
    expect(authService.getToken()).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
  });

  it('does not log out when Cloudflare R2 returns a 403 XML error', async () => {
    const file = new File(['image-bytes'], 'portrait.jpg', { type: 'image/jpeg' });
    component['addFiles']([file]);

    const uploadPromise = component.uploadAll();
    await Promise.resolve();

    const presignReq = httpMock.expectOne(`${API_BASE_URL}/photos/shoots/${shootId}/presign`);
    const presignedUrl = 'https://acct.r2.cloudflarestorage.com/bucket/shoots/123/originals/abc.jpg';
    presignReq.flush({
      uploads: [
        {
          photoId: 'photo-1',
          fileName: 'portrait.jpg',
          method: 'PUT',
          url: presignedUrl,
          headers: { 'Content-Type': 'image/jpeg' },
          size: file.size,
          expiresIn: 600,
        },
      ],
    });

    await Promise.resolve();
    const r2Req = httpMock.expectOne(presignedUrl);
    r2Req.flush('<Error><Code>SignatureDoesNotMatch</Code><Message>Signature mismatch</Message></Error>', {
      status: 403,
      statusText: 'Forbidden',
    });

    await uploadPromise;

    expect(authService.getToken()).toBe('photographer-jwt');
    expect(component.files()[0].status).toBe('error');
    expect(component.files()[0].errorMsg).toBe('R2 SignatureDoesNotMatch: Signature mismatch');
  });
});
