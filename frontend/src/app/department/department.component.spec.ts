import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrService } from 'ngx-toastr';
import { DepartmentComponent } from './department.component';
import { DepartmentService } from './department.service';

describe('DepartmentComponent', () => {
  let component: DepartmentComponent;
  let fixture: ComponentFixture<DepartmentComponent>;
  let serviceSpy: jasmine.SpyObj<DepartmentService>;
  let toastrSpy: jasmine.SpyObj<ToastrService>;

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('DepartmentService', ['getDepartment', 'addDepartment', 'updateDept']);
    serviceSpy.getDepartment.and.callFake((_req: any, cb: any) => cb([]));
    toastrSpy = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']);

    await TestBed.configureTestingModule({
      imports: [DepartmentComponent, RouterTestingModule, NoopAnimationsModule],
      providers: [
        { provide: DepartmentService, useValue: serviceSpy },
        { provide: ToastrService, useValue: toastrSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DepartmentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show contact support message and not call addDepartment when adding is triggered', () => {
    component.notifySupportForAdd();
    expect(toastrSpy.warning).toHaveBeenCalledWith(
      'Please contact support to add a new department.',
      'Contact Support'
    );

    component.save();
    expect(serviceSpy.addDepartment).not.toHaveBeenCalled();
  });
});
