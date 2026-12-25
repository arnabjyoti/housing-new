import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrService } from 'ngx-toastr';
import { QuarterService } from 'src/app/admin/quarter/quarter.service';
import { QuarterRegistryComponent } from './quarter-registry.component';

describe('QuarterRegistryComponent', () => {
  let component: QuarterRegistryComponent;
  let fixture: ComponentFixture<QuarterRegistryComponent>;
  let quarterServiceSpy: jasmine.SpyObj<QuarterService>;
  let toastrSpy: jasmine.SpyObj<ToastrService>;

  const sampleUnits = [
    {
      quarter_unit_id: 1,
      loc_id: 10,
      sec_id: 20,
      location_name: 'Itanagar',
      sctor_name: 'C-Sector',
      qrtr_type: 'TYPE II',
      qrtr_no: '5',
      qrtr_longitude: '',
      qrtr_letitude: '',
      gMapLink: '',
      occupancy_status: 'Vacant',
      is_vacant: true,
      current_allottee: 'Old Allottee',
      current_aadhaar: '111122223333',
      dept_name: 'PWD',
      designation: 'JE',
      source_label: 'Quarter Master',
      allotted_date: '2024-01-01',
      vacated_date: '2026-12-01',
      vacant_remark: 'Transferred',
      history_count: 1,
      past_count: 1,
      photo_1: '',
      photo_2: '',
      photo_3: '',
      photo_4: ''
    },
    {
      quarter_unit_id: 2,
      loc_id: 10,
      sec_id: 21,
      location_name: 'Itanagar',
      sctor_name: 'E-Sector',
      qrtr_type: 'TYPE III',
      qrtr_no: '12',
      qrtr_longitude: '',
      qrtr_letitude: '',
      gMapLink: '',
      occupancy_status: 'Occupied',
      is_vacant: false,
      current_allottee: 'Current Allottee',
      current_aadhaar: '444455556666',
      dept_name: 'Power',
      designation: 'AE',
      source_label: 'Fresh Application',
      allotted_date: '2026-12-05',
      vacated_date: null,
      vacant_remark: '',
      history_count: 2,
      past_count: 1,
      photo_1: 'quarter_user/photo1.jpg',
      photo_2: '',
      photo_3: '',
      photo_4: ''
    }
  ];

  beforeEach(async () => {
    quarterServiceSpy = jasmine.createSpyObj('QuarterService', [
      'getLocation',
      'getSectorData',
      'getQuarterUnitsList',
      'getQuarterHistory'
    ]);
    quarterServiceSpy.getLocation.and.callFake((_req: any, cb: any) => cb([{ id: 10, loc_name: 'Itanagar', status: '1' }]));
    quarterServiceSpy.getSectorData.and.callFake((_loc: any, cb: any) => cb([]));
    quarterServiceSpy.getQuarterUnitsList.and.callFake((cb: any) => cb(sampleUnits));
    quarterServiceSpy.getQuarterHistory.and.callFake((_id: any, cb: any) =>
      cb({
        status: true,
        unit: { id: 2, location_name: 'Itanagar', sctor_name: 'E-Sector', qrtr_type: 'TYPE III', qrtr_no: '12', occupancy_status: 'Occupied' },
        history: [{ allottee_name: 'Current Allottee', is_current: true }]
      })
    );

    toastrSpy = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']);

    await TestBed.configureTestingModule({
      imports: [QuarterRegistryComponent, RouterTestingModule, NoopAnimationsModule],
      providers: [
        { provide: QuarterService, useValue: quarterServiceSpy },
        { provide: ToastrService, useValue: toastrSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(QuarterRegistryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load summary counts and filter by occupancy status', () => {
    expect(component.summary).toEqual({
      total: 2,
      occupied: 1,
      vacant: 1,
      withHistory: 2
    });
    expect(component.dataSource.data.length).toBe(2);

    component.setQuickOccupancy('Vacant');
    expect(component.dataSource.data.length).toBe(1);
    expect(component.dataSource.data[0].quarter_unit_id).toBe(1);
  });

  it('should fetch quarter unit history when opening details', () => {
    component.openUnitDetails(sampleUnits[1]);
    expect(quarterServiceSpy.getQuarterHistory).toHaveBeenCalledWith(2, jasmine.any(Function));
    expect(component.unitHistory.length).toBe(1);
  });
});
