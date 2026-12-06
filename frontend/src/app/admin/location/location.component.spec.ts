import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrService } from 'ngx-toastr';
import { LocationComponent } from './location.component';
import { LocationService } from './location.service';

describe('LocationComponent', () => {
  let component: LocationComponent;
  let fixture: ComponentFixture<LocationComponent>;
  let serviceSpy: jasmine.SpyObj<LocationService>;
  let toastrSpy: jasmine.SpyObj<ToastrService>;

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('LocationService', ['getLocation', 'addLocation', 'updateLocation', 'deleteLocation']);
    serviceSpy.getLocation.and.callFake((_req: any, cb: any) => cb([]));
    toastrSpy = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']);

    await TestBed.configureTestingModule({
      imports: [LocationComponent, RouterTestingModule, NoopAnimationsModule],
      providers: [
        { provide: LocationService, useValue: serviceSpy },
        { provide: ToastrService, useValue: toastrSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LocationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show contact support message and not call addLocation when adding is triggered', () => {
    component.notifySupportForAdd();
    expect(toastrSpy.warning).toHaveBeenCalledWith(
      'Please contact support to add a new location.',
      'Contact Support'
    );

    component.save();
    expect(serviceSpy.addLocation).not.toHaveBeenCalled();
  });
});
