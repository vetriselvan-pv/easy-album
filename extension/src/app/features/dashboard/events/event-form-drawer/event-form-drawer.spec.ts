import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EventFormDrawer } from './event-form-drawer';

describe('EventFormDrawer', () => {
  let fixture: ComponentFixture<EventFormDrawer>;
  let component: EventFormDrawer;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventFormDrawer],
    }).compileComponents();

    fixture = TestBed.createComponent(EventFormDrawer);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('clients', [
      { id: 'c1', name: 'Ananya Kapoor', phoneNumber: '+91 98200 88412' },
    ]);
    fixture.detectChanges();
  });

  it('auto-fills primary phone when a client is selected and toggles coverage', () => {
    component.onClientSelected({ target: { value: 'c1' } } as unknown as Event);
    expect(component.eventForm.controls.eventContact.value).toBe('+91 98200 88412');

    component.toggleService('CAMERA', { target: { checked: true } } as unknown as Event);
    component.toggleService('DRONE', { target: { checked: true } } as unknown as Event);
    expect(component.isServiceSelected('CAMERA')).toBe(true);
    expect(component.isServiceSelected('DRONE')).toBe(true);

    component.toggleService('DRONE', { target: { checked: false } } as unknown as Event);
    expect(component.isServiceSelected('DRONE')).toBe(false);
  });
});
