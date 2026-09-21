import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClientPortal } from './client-portal';

describe('ClientPortal', () => {
  let component: ClientPortal;
  let fixture: ComponentFixture<ClientPortal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientPortal],
    }).compileComponents();

    fixture = TestBed.createComponent(ClientPortal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
