import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Bookingcalender } from './bookingcalender';

describe('Bookingcalender', () => {
  let component: Bookingcalender;
  let fixture: ComponentFixture<Bookingcalender>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Bookingcalender]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Bookingcalender);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
