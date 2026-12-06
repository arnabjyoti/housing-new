import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrService } from 'ngx-toastr';
import { SectorComponent } from './sector.component';
import { SectorService } from './sector.service';

describe('SectorComponent', () => {
  let component: SectorComponent;
  let fixture: ComponentFixture<SectorComponent>;
  let serviceSpy: jasmine.SpyObj<SectorService>;
  let toastrSpy: jasmine.SpyObj<ToastrService>;

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('SectorService', ['getSector', 'getLocation', 'addSector']);
    serviceSpy.getSector.and.callFake((_req: any, cb: any) => cb([]));
    serviceSpy.getLocation.and.callFake((_req: any, cb: any) => cb([]));
    toastrSpy = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']);

    await TestBed.configureTestingModule({
      imports: [SectorComponent, RouterTestingModule, NoopAnimationsModule],
      providers: [
        { provide: SectorService, useValue: serviceSpy },
        { provide: ToastrService, useValue: toastrSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show contact support message and not call addSector when adding is triggered', () => {
    component.notifySupportForAdd();
    expect(toastrSpy.warning).toHaveBeenCalledWith(
      'Please contact support to add a new sector.',
      'Contact Support'
    );

    component.save();
    expect(serviceSpy.addSector).not.toHaveBeenCalled();
  });
});
