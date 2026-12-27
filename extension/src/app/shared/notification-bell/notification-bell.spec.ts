import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { API_BASE_URL } from '../../core/api.config';
import { AuthService } from '../../core/services/auth.service';
import { AppNotification, NotificationService } from '../../core/services/notification.service';
import { NotificationBell } from './notification-bell';

describe('NotificationBell', () => {
  let fixture: ComponentFixture<NotificationBell>;
  let component: NotificationBell;
  let httpMock: HttpTestingController;
  let notificationService: NotificationService;
  let router: Router;

  const sampleNotifications: AppNotification[] = [
    {
      id: 'notif-1',
      type: 'CUSTOMER_JOINED_EVENT',
      title: 'Customer Joined Event',
      body: 'Anita joined "Wedding".',
      eventId: 'event-123',
      readAt: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'notif-2',
      type: 'GALLERY_PAID',
      title: 'Gallery Paid',
      body: 'Payment confirmed for "Reception".',
      eventId: 'event-456',
      readAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    },
  ];

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [NotificationBell],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    const authService = TestBed.inject(AuthService);
    authService.setToken('photographer-jwt');
    notificationService = TestBed.inject(NotificationService);
    router = TestBed.inject(Router);

    fixture = TestBed.createComponent(NotificationBell);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
    notificationService.disconnect();
    sessionStorage.clear();
  });

  it('loads notifications, displays unread count, and marks all as read', async () => {
    const loadPromise = notificationService.loadNotifications();
    const getReq = httpMock.expectOne(`${API_BASE_URL}/notifications`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush({ unreadCount: 1, notifications: sampleNotifications });
    await loadPromise;

    fixture.detectChanges();
    expect(notificationService.unreadCount()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1');

    const markAllPromise = notificationService.markAllAsRead();
    const postReq = httpMock.expectOne(`${API_BASE_URL}/notifications/read-all`);
    expect(postReq.request.method).toBe('POST');
    postReq.flush({ unreadCount: 0 });
    await markAllPromise;

    fixture.detectChanges();
    expect(notificationService.unreadCount()).toBe(0);
    expect(notificationService.notifications().every((n) => !!n.readAt)).toBe(true);
  });

  it('marks a notification as read and navigates to its route when clicked', async () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    notificationService.notifications.set(sampleNotifications);
    notificationService.unreadCount.set(1);
    component.isOpen.set(true);
    fixture.detectChanges();

    const openPromise = component.openNotification(sampleNotifications[0]);
    const patchReq = httpMock.expectOne(`${API_BASE_URL}/notifications/notif-1/read`);
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ ...sampleNotifications[0], readAt: new Date().toISOString() });
    await openPromise;

    expect(component.isOpen()).toBe(false);
    expect(notificationService.unreadCount()).toBe(0);
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/events', 'event-123', 'photos']);
  });
});
