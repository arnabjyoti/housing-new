import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { QuarterService } from 'src/app/admin/quarter/quarter.service';
import { updateMatTableData } from 'src/app/services/table-filter';
import { environment } from 'src/environments/environment';

export interface QuarterUnitOverviewItem {
  quarter_unit_id: number;
  loc_id: number | string;
  sec_id: number | string;
  location_name: string;
  sctor_name: string;
  qrtr_type: string;
  qrtr_no: string;
  qrtr_longitude: string;
  qrtr_letitude: string;
  gMapLink: string;
  occupancy_status: string;
  is_vacant: boolean;
  current_allottee: string;
  current_aadhaar: string;
  dept_name: string;
  designation: string;
  source_label: string;
  allotted_date: string | null;
  vacated_date: string | null;
  vacant_remark: string;
  history_count: number;
  past_count: number;
  photo_1: string;
  photo_2: string;
  photo_3: string;
  photo_4: string;
}

@Component({
  selector: 'app-quarter-registry',
  templateUrl: './quarter-registry.component.html',
  styleUrls: ['./quarter-registry.component.css'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatButtonModule
  ]
})
export class QuarterRegistryComponent implements OnInit {
  public readonly displayedColumns: string[] = [
    'sl',
    'location_name',
    'sctor_name',
    'qrtr_type',
    'qrtr_no',
    'occupancy_status',
    'current_allottee',
    'history_count',
    'action'
  ];

  public dataSource = new MatTableDataSource<QuarterUnitOverviewItem>([]);
  @ViewChild(MatPaginator) paginator?: MatPaginator;
  @ViewChild(MatSort) sort?: MatSort;

  public endpoint = environment.BASE_URL;
  public allUnits: QuarterUnitOverviewItem[] = [];
  public locationList: any[] = [];
  public sectorList: any[] = [];
  public quarterTypes: string[] = [];
  public isLoading = false;

  public summary = {
    total: 0,
    occupied: 0,
    vacant: 0,
    withHistory: 0
  };

  public filters = {
    search: '',
    loc_id: '',
    sec_id: '',
    qrtr_type: '',
    occupancy: 'All',
    historyOnly: false
  };

  public selectedUnit: QuarterUnitOverviewItem | null = null;
  public unitDetails: any = null;
  public unitHistory: any[] = [];
  public historyLoading = false;

  constructor(
    private quarterService: QuarterService,
    private toastr: ToastrService
  ) {}

  ngOnInit(): void {
    this.loadLocations();
    this.loadUnits();
  }

  loadLocations(): void {
    this.quarterService.getLocation({}, (res: any) => {
      if (Array.isArray(res)) {
        this.locationList = res.filter((loc: any) => loc && loc.status !== '0' && loc.status !== 0);
      }
    });
  }

  loadUnits(): void {
    this.isLoading = true;
    this.quarterService.getQuarterUnitsList((res: any) => {
      this.isLoading = false;
      const list: QuarterUnitOverviewItem[] = Array.isArray(res) ? res : [];
      this.allUnits = list;

      const typeSet = new Set<string>();
      for (const item of list) {
        if (item.qrtr_type) typeSet.add(item.qrtr_type);
      }
      this.quarterTypes = Array.from(typeSet).sort((a, b) => a.localeCompare(b));

      this.summary = {
        total: list.length,
        occupied: list.filter((u) => !u.is_vacant).length,
        vacant: list.filter((u) => u.is_vacant).length,
        withHistory: list.filter((u) => u.past_count > 0 || u.history_count > 1).length
      };

      this.applyFilters();
    });
  }

  onLocationChange(): void {
    this.filters.sec_id = '';
    this.sectorList = [];
    if (this.filters.loc_id) {
      this.quarterService.getSectorData(this.filters.loc_id, (res: any) => {
        this.sectorList = Array.isArray(res) ? res : [];
      });
    }
    this.applyFilters();
  }

  setQuickOccupancy(mode: 'All' | 'Occupied' | 'Vacant'): void {
    this.filters.occupancy = mode;
    this.filters.historyOnly = false;
    this.applyFilters();
  }

  toggleHistoryOnly(): void {
    this.filters.historyOnly = !this.filters.historyOnly;
    if (this.filters.historyOnly) {
      this.filters.occupancy = 'All';
    }
    this.applyFilters();
  }

  resetFilters(): void {
    this.filters = {
      search: '',
      loc_id: '',
      sec_id: '',
      qrtr_type: '',
      occupancy: 'All',
      historyOnly: false
    };
    this.sectorList = [];
    this.applyFilters();
  }

  applyFilters(): void {
    const query = (this.filters.search || '').trim().toLowerCase();
    const filtered = this.allUnits.filter((item) => {
      if (this.filters.loc_id && String(item.loc_id) !== String(this.filters.loc_id)) return false;
      if (this.filters.sec_id && String(item.sec_id) !== String(this.filters.sec_id)) return false;
      if (this.filters.qrtr_type && item.qrtr_type !== this.filters.qrtr_type) return false;
      if (this.filters.occupancy === 'Occupied' && item.is_vacant) return false;
      if (this.filters.occupancy === 'Vacant' && !item.is_vacant) return false;
      if (this.filters.historyOnly && item.past_count === 0 && item.history_count <= 1) return false;

      if (query) {
        const haystack = [
          item.location_name,
          item.sctor_name,
          item.qrtr_type,
          item.qrtr_no,
          item.current_allottee,
          item.current_aadhaar,
          item.dept_name,
          item.designation
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    this.dataSource = updateMatTableData(this.dataSource, filtered, this.paginator, this.sort);
  }

  openUnitDetails(unit: QuarterUnitOverviewItem): void {
    this.selectedUnit = unit;
    this.unitDetails = null;
    this.unitHistory = [];
    this.historyLoading = true;

    this.quarterService.getQuarterHistory(unit.quarter_unit_id, (res: any) => {
      this.historyLoading = false;
      if (!res || res.status === false) {
        this.toastr.error(res?.message || 'Unable to load quarter details and history.', 'Error');
        return;
      }
      this.unitDetails = res.unit || null;
      this.unitHistory = Array.isArray(res.history) ? res.history : [];
    });
  }

  closeModal(): void {
    this.selectedUnit = null;
    this.unitDetails = null;
    this.unitHistory = [];
  }

  getDocUrl(rawPath: string | null | undefined): string {
    const val = (rawPath || '').trim();
    if (!val) return '';
    if (val.startsWith('quarter_user/') || val.startsWith('user/')) {
      return `${this.endpoint}/docs/${val}`;
    }
    return `${this.endpoint}/docs/quarter_user/${val}`;
  }
}
