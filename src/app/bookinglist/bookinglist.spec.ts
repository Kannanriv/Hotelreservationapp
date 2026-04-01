import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Bookinglist } from './bookinglist';

describe('Bookinglist', () => {
  let component: Bookinglist;
  let fixture: ComponentFixture<Bookinglist>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Bookinglist]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Bookinglist);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
