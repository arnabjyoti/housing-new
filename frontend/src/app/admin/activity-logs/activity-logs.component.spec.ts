import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { NgxSpinnerService } from 'ngx-spinner';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { ActivityLogsComponent } from './activity-logs.component';
import { ActivityLogsService } from './activity-logs.service';

describe('ActivityLogsComponent', () => {
  let component: ActivityLogsComponent;
  let fixture: ComponentFixture<ActivityLogsComponent>;
  let serviceSpy: jasmine.SpyObj<ActivityLogsService>;
  let toastrSpy: jasmine.SpyObj<ToastrService>;
  let spinnerSpy: jasmine.SpyObj<NgxSpinnerService>;
  let router: Router;

  const sampleListResponse = {
    status: true,
    items: [
      {
        id: 1,
        actorId: 1,
        actorName: 'Super Admin',
        actorRole: 'SuperAdmin',
        actorEmail: 'super@example.com',
        action: 'CREATE_QUARTER',
        method: 'POST',
        endpoint: '/api/addQuarter',
        targetId: '42',
        description: 'Super Admin added Quarter No. A-10 (TYPE II) for allottee Alice Smith [Quarter ID: 42].',
        outcome: 'Success' as const,
        httpStatus: 200,
        ipAddress: '127.0.0.1',
        createdAt: '2026-12-03T08:00:00.000Z'
      }
    ],
    total: 1,
    page: 1,
    pageSize: 20,
    summary: {
      totalAll: 1,
      successCount: 1,
      failedCount: 0
    }
  };

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('ActivityLogsService', ['getLogs']);
    toastrSpy = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']);
    spinnerSpy = jasmine.createSpyObj('NgxSpinnerService', ['show', 'hide']);

    serviceSpy.getLogs.and.returnValue(of(sampleListResponse));

    await TestBed.configureTestingModule({
      imports: [ActivityLogsComponent, RouterTestingModule, NoopAnimationsModule],
      providers: [
        { provide: ActivityLogsService, useValue: serviceSpy },
        { provide: ToastrService, useValue: toastrSpy },
        { provide: NgxSpinnerService, useValue: spinnerSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');
  });

  afterEach(() => {
    localStorage.removeItem('token');
  });

  it('redirects non-SuperAdmin users to /home without loading logs', () => {
    localStorage.setItem('token', JSON.stringify({ usr: { id: 2, role: 'admin', accessKeyword: 'Admin' } }));
    fixture = TestBed.createComponent(ActivityLogsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(router.navigate).toHaveBeenCalledWith(['/home']);
    expect(serviceSpy.getLogs).not.toHaveBeenCalled();
  });

  it('loads activity logs and summary counts for SuperAdmin users', () => {
    localStorage.setItem('token', JSON.stringify({ usr: { id: 1, role: 'admin', accessKeyword: 'SuperAdmin' } }));
    fixture = TestBed.createComponent(ActivityLogsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(serviceSpy.getLogs).toHaveBeenCalled();
    expect(component.logs.length).toBe(1);
    expect(component.summary.totalAll).toBe(1);
    expect(component.summary.successCount).toBe(1);
  });

  it('applies and resets filters cleanly', () => {
    localStorage.setItem('token', JSON.stringify({ usr: { id: 1, role: 'admin', accessKeyword: 'SuperAdmin' } }));
    fixture = TestBed.createComponent(ActivityLogsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    component.filters.search = 'Alice';
    component.filters.outcome = 'Success';
    component.pageIndex = 2;
    component.applyFilters();

    expect(component.pageIndex).toBe(0);
    expect(serviceSpy.getLogs).toHaveBeenCalledWith({
      search: 'Alice',
      outcome: 'Success',
      dateFrom: '',
      dateTo: '',
      page: 1,
      pageSize: 20
    });

    component.resetFilters();
    expect(component.filters).toEqual({ search: '', outcome: '', dateFrom: '', dateTo: '' });
  });

  it('opens and closes the read-only view modal', () => {
    localStorage.setItem('token', JSON.stringify({ usr: { id: 1, role: 'admin', accessKeyword: 'SuperAdmin' } }));
    fixture = TestBed.createComponent(ActivityLogsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    component.openViewModal(sampleListResponse.items[0]);
    expect(component.selectedLog).toEqual(sampleListResponse.items[0]);

    component.closeViewModal();
    expect(component.selectedLog).toBeNull();
  });
});
