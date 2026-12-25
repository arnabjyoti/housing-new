import { Component, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { QuarterService } from './quarter.service';
import { environment } from 'src/environments/environment';
import { isBlankValue, trimString, validateDobValue, validateQuarterFields } from 'src/app/services/quarter-validation';
import {
  AadhaarDuplicateGroup,
  AadhaarDuplicateScopeFilter,
  createEmptyQuarterDuplicateReport,
  filterAadhaarDuplicateGroups,
  filterMissingAadhaarItems,
  filterQuarterDuplicateGroups,
  findLocalQuarterDuplicate,
  formatQuarterSourceLabel,
  MissingAadhaarItem,
  MissingAadhaarSourceFilter,
  QuarterDuplicateFilterMode,
  QuarterDuplicateGroup,
  QuarterDuplicateRecord,
  QuarterDuplicateReport
} from 'src/app/services/quarter-duplicates';
import { updateMatTableData } from 'src/app/services/table-filter';
import { CommonModule } from '@angular/common';
import { ToastrService } from 'ngx-toastr';
import * as _ from 'lodash'
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';

import * as pdfMake from 'pdfmake/build/pdfmake';
import * as pdfFonts from 'pdfmake/build/vfs_fonts';

(pdfMake as any).vfs = (pdfFonts as any).vfs;

export interface locationData {
  id: string,
  location_name: string,
}

@Component({
  selector: 'app-quarter',
  templateUrl: './quarter.component.html',
  styleUrls: ['./quarter.component.css'],
  standalone: true,
  imports: [NgxSpinnerModule, MatTableModule, MatPaginatorModule, MatButtonModule, MatInputModule, FormsModule, MatFormFieldModule, CommonModule, MatSortModule],
})
export class QuarterComponent implements OnInit {

  public displayedColumns: string[] = ['Sl', 'allottee_name', 'dept_name', 'designation', 'location', 'sector', 'type', 'qrtr_no', 'occupancy', 'action'];
  dataSource !: MatTableDataSource<locationData>
  @ViewChild(MatPaginator) paginator !: MatPaginator;
  @ViewChild(MatSort) sort !: MatSort;
  public endpoint: any;
  public currentUser: any;

  filteredSectors: any[] = [];

  isEditing = false;

  public locationData: any[] = [];

  public tempLoc: any[] = [];

  public selectedQuarter: any = {
    history_id: null,
    quarter_unit_id: null,
    id: "",
    allottee_name: '',
    aadhaar_number: '',
    aadhaar_doc: '',
    adhar: '',
    dob: '',
    designation: '',
    dept_name: '',
    department_id: '',
    gMapLink: '',
    location_name: "",
    loc_id: "",
    sctor_name: "",
    qrtr_no: '',
    qrtr_type: '',
    allotment_order: '',
    sec_id: '',
    type: '',
    table_from: '',
    status_type: '',
    occupancy_status: 'Occupied',
    is_vacant: false,
    allotted_date: '',
    vacated_date: '',
    vacant_remark: '',
    history_count: 0,
    qrtr_longitude: '',
    qrtr_letitude: '',
    photo_1: '',
    photo_2: '',
    photo_3: '',
    photo_4: '',
    userId: '',
  }

  public occupiedCount: number = 0;
  public vacantCount: number = 0;
  public showVacateForm: boolean = false;
  public isVacating: boolean = false;
  public vacateForm = {
    vacated_at: '',
    vacant_remark: ''
  };
  public showHistorySection: boolean = false;
  public unitHistoryLoading: boolean = false;
  public unitHistoryList: any[] = [];

  public qtr: any = {
    allottee_name: '',
    aadhaar_number: '',
    dob: '',
    designation: '',
    department_id: '',
    gMapLink: '',
    qrtr_no: '',
    type: '',
    loc_id: '',
    sec_id: '',
    qrtr_longitude: '',
    qrtr_letitude: '',
  }

  public aadhaarError: string = '';
  public isAadhaarExist: boolean = false;
  public editAadhaarError: string = '';
  public isEditAadhaarExist: boolean = false;
  public duplicateQuarterError: string = '';
  public isDuplicateQuarterExist: boolean = false;
  public editDuplicateQuarterError: string = '';
  public isEditDuplicateQuarterExist: boolean = false;

  public duplicateReport: QuarterDuplicateReport = createEmptyQuarterDuplicateReport();
  public isDuplicatesLoading: boolean = false;
  public duplicateLoadError: string = '';
  public showDuplicatesPanel: boolean = false;
  public activeDuplicateTab: 'quarter' | 'aadhaar' | 'missing_aadhaar' = 'quarter';
  public quarterDuplicateFilterMode: QuarterDuplicateFilterMode = 'all';
  public quarterDuplicateSearch: string = '';
  public aadhaarDuplicateScopeFilter: AadhaarDuplicateScopeFilter = 'all';
  public aadhaarDuplicateSearch: string = '';
  public missingAadhaarSourceFilter: MissingAadhaarSourceFilter = 'all';
  public missingAadhaarLocationFilter: string = '';
  public missingAadhaarSearch: string = '';
  public filteredQuarterDuplicateGroups: QuarterDuplicateGroup[] = [];
  public filteredAadhaarDuplicateGroups: AadhaarDuplicateGroup[] = [];
  public filteredMissingAadhaarItems: MissingAadhaarItem[] = [];
  public missingAadhaarPageIndex: number = 0;
  public missingAadhaarPageSize: number = 25;
  public missingAadhaarInputs: Record<string, string> = {};
  public missingAadhaarFiles: Record<string, File> = {};
  public missingAadhaarErrors: Record<string, string> = {};
  public missingAadhaarDuplicateFlags: Record<string, boolean> = {};
  public missingAadhaarSaving: Record<string, boolean> = {};

  public data1: any[] = [];

  public data2: any[] = [];

  public data3: any[] = [];

  public mergedData: any[] = [];

  public sectorData: any[] = [];
  public quarterData: any;

  public sectorList: any;

  public hideForm: boolean = false;
  public showButton: boolean = true;

  public isSaving: boolean = false;
  public returnMsg: any;

  public departmentName: any;


  // public uploadImageObject: any = {
  //   panImg: '',
  //   adharImg: ''
  // }
  public acceptfileType: string = "image";
  public allotment: string = "Choose File";
  public addAadhaarDocLabel: string = "Choose File";

  public isLodaing = true;



  //filter
  public filter: any = {
    loc_id: '',
    sec_id: '',
    type: '',
    dept_id: '',
    occupancy: 'Occupied',
  }
  public apiResponse: any = [];



  uploadImageObject: any = {
    Allot: null,
    aadhaar: null,
    addAadhaar: null,
    photo1: null,
    photo2: null,
    photo3: null,
    photo4: null,
    imageFiles: {
      Allot: null,
      aadhaar: null,
      photo1: null,
      photo2: null,
      photo3: null,
      photo4: null
    }
  };
  
  photoLabels: any = {
    Allot: 'Choose File',
    aadhaar: 'Choose File',
    photo1: 'Choose File',
    photo2: 'Choose File',
    photo3: 'Choose File',
    photo4: 'Choose File'
  };


  originalQuarter: any = null;

  constructor(
    private spinner: NgxSpinnerService,
    private QuarterService: QuarterService,
    private toastr: ToastrService,
  ) {
    this.endpoint = environment.BASE_URL;
    this.init();
  }
  init = () => {
    let token = JSON.parse(JSON.stringify(localStorage.getItem('token')));
    token = JSON.parse(token);
    this.currentUser = token?.usr;
    // // console.log("Token=", token);
    if (!token.usr.accessKeyword) {
      // // console.log("gggggggggggggggggggggg");

      return;
    }
  }


  ngOnInit(): void {
    this.spiner();
    this.department();
    this.location();

    this.loadData();

    
    // this.ApprovedApplyData();
    // this.mergeTables();
    // this.quarter();
  }

// Function to filter sectors based on selected location
filterSectors() {
  const locId = this.selectedQuarter?.loc_id;
  this.QuarterService.getSectorData(locId, (callback: any) => {
    this.sectorList = callback || [];

    if (!locId) {
      this.filteredSectors = [];
      return;
    }

    // Filter and normalize IDs to numbers
    this.filteredSectors = this.sectorList
      .filter((sector: any) => Number(sector.locationId) === Number(locId))
      .map((s: any) => ({ ...s, id: Number(s.id), locationId: Number(s.locationId) }));

    // Normalize selectedQuarter.sec_id to number if present
if (!this.selectedQuarter?.sec_id) {
  this.selectedQuarter.sec_id = this.filteredSectors[0]?.id ?? ''; // keep as string
}
    // Only set default when sec_id is actually null/undefined (don't overwrite existing)
    if (this.selectedQuarter?.sec_id == null) {
      this.selectedQuarter.sec_id = this.filteredSectors[0]?.id ?? null;
    }

    // debug logs (remove later if OK)
    console.log('filteredSectors sample id/type:', this.filteredSectors[0]?.id, typeof this.filteredSectors[0]?.id);
    console.log('selectedQuarter.sec_id / type:', this.selectedQuarter?.sec_id, typeof this.selectedQuarter?.sec_id);
  });
}




closeUpdateModal(){
  this.isEditing = false;
  this.originalQuarter = null; // clear backup
  this.editAadhaarError = '';
  this.isEditAadhaarExist = false;
  this.editDuplicateQuarterError = '';
  this.isEditDuplicateQuarterExist = false;
  this.showVacateForm = false;
  this.isVacating = false;
  this.showHistorySection = false;
  this.unitHistoryList = [];
  this.uploadImageObject.aadhaar = null;
  this.uploadImageObject.imageFiles.aadhaar = null;
  this.photoLabels.aadhaar = 'Choose File';
  // this.loadData();
}


spiner() {
  this.spinner.show();
  setTimeout(() => {
    this.spinner.hide();
  }, 15000);
}

  toggleEdit() {
  if (!this.isEditing) {
    // entering edit mode: deep copy current state
    this.originalQuarter = JSON.parse(JSON.stringify(this.selectedQuarter || {}));
  } else {
    // cancelling edit: restore values WITHOUT replacing the object reference
    const restored = JSON.parse(JSON.stringify(this.originalQuarter || {}));
    // Clear current keys then assign restored keys (preserve object reference)
    Object.keys(this.selectedQuarter || {}).forEach(k => {
  delete (this.selectedQuarter as any)[k];
  this.originalQuarter = null; // clear backup
});
    Object.assign(this.selectedQuarter, restored);
  }

  this.isEditing = !this.isEditing;
  this.editAadhaarError = '';
  this.isEditAadhaarExist = false;
  this.editDuplicateQuarterError = '';
  this.isEditDuplicateQuarterExist = false;

  // Refresh the sectors list (we need the options to show)
  this.filterSectors();
}




  loadData() {
    this.isLodaing = true;
    this.spiner();
    this.loadDuplicateReport();

    this.QuarterService.getQuarterUnits((rows: any) => {
      this.isLodaing = false;
      const list = Array.isArray(rows) ? rows : [];
      this.mergedData = list;
      this.apiResponse = list;
      this.occupiedCount = list.filter((item: any) => !item.is_vacant).length;
      this.vacantCount = list.filter((item: any) => Boolean(item.is_vacant)).length;
      this.applyTableFilters();
    });
  }

  getDocUrl(rawPath: string | null | undefined, tableFrom?: string, userId?: any): string {
    const val = trimString(rawPath);
    if (!val) return '';
    if (val.startsWith('quarter_user/') || val.startsWith('user/')) {
      return `${this.endpoint}/docs/${val}`;
    }
    if (tableFrom === 'data1') {
      return `${this.endpoint}/docs/quarter_user/${val}`;
    }
    if ((tableFrom === 'data2' || tableFrom === 'data3') && userId) {
      return `${this.endpoint}/docs/user/${userId}_/${val}`;
    }
    return `${this.endpoint}/docs/quarter_user/${val}`;
  }

  loadDuplicateReport(): void {
    this.isDuplicatesLoading = true;
    this.duplicateLoadError = '';
    this.QuarterService.getQuarterDuplicates((res: any) => {
      this.isDuplicatesLoading = false;
      if (!res || res.status === false) {
        this.duplicateLoadError = 'Unable to load duplicate summary.';
        return;
      }
      const empty = createEmptyQuarterDuplicateReport();
      this.duplicateReport = {
        aadhaar: { ...empty.aadhaar, ...(res.aadhaar || {}) },
        quarter: { ...empty.quarter, ...(res.quarter || {}) },
        missingAadhaar: { ...empty.missingAadhaar, ...(res.missingAadhaar || {}) }
      };
      this.applyDuplicateListFilters();
    });
  }

  toggleDuplicatePanel(tab: 'quarter' | 'aadhaar' | 'missing_aadhaar'): void {
    if (this.showDuplicatesPanel && this.activeDuplicateTab === tab) {
      this.showDuplicatesPanel = false;
      return;
    }
    this.activeDuplicateTab = tab;
    this.showDuplicatesPanel = true;
    this.applyDuplicateListFilters();
  }

  switchDuplicateTab(tab: 'quarter' | 'aadhaar' | 'missing_aadhaar'): void {
    this.activeDuplicateTab = tab;
    this.applyDuplicateListFilters();
  }

  setQuarterDuplicateMode(mode: QuarterDuplicateFilterMode): void {
    this.quarterDuplicateFilterMode = mode;
    this.applyDuplicateListFilters();
  }

  onMissingAadhaarFilterChange(): void {
    this.missingAadhaarPageIndex = 0;
    this.applyDuplicateListFilters();
  }

  applyDuplicateListFilters(): void {
    this.filteredQuarterDuplicateGroups = filterQuarterDuplicateGroups(
      this.duplicateReport.quarter.groups,
      this.quarterDuplicateFilterMode,
      this.quarterDuplicateSearch
    );
    this.filteredAadhaarDuplicateGroups = filterAadhaarDuplicateGroups(
      this.duplicateReport.aadhaar.groups,
      this.aadhaarDuplicateScopeFilter,
      this.aadhaarDuplicateSearch
    );
    this.filteredMissingAadhaarItems = filterMissingAadhaarItems(
      this.duplicateReport.missingAadhaar.items,
      this.missingAadhaarSourceFilter,
      this.missingAadhaarLocationFilter,
      this.missingAadhaarSearch
    );
    const maxPage = Math.max(0, this.missingAadhaarTotalPages - 1);
    if (this.missingAadhaarPageIndex > maxPage) {
      this.missingAadhaarPageIndex = maxPage;
    }
  }

  get missingAadhaarTotalPages(): number {
    const total = this.filteredMissingAadhaarItems.length;
    return Math.max(1, Math.ceil(total / this.missingAadhaarPageSize));
  }

  get pagedMissingAadhaarItems(): MissingAadhaarItem[] {
    const start = this.missingAadhaarPageIndex * this.missingAadhaarPageSize;
    return this.filteredMissingAadhaarItems.slice(start, start + this.missingAadhaarPageSize);
  }

  setMissingAadhaarPage(pageIndex: number): void {
    const clamped = Math.max(0, Math.min(pageIndex, this.missingAadhaarTotalPages - 1));
    this.missingAadhaarPageIndex = clamped;
  }

  getMissingRowKey(item: Pick<MissingAadhaarItem, 'table_from' | 'id'>): string {
    return `${item.table_from}_${item.id}`;
  }

  onMissingAadhaarInput(item: MissingAadhaarItem, event: any): void {
    const key = this.getMissingRowKey(item);
    const raw = event?.target?.value || '';
    const clean = String(raw).replace(/\D/g, '').slice(0, 12);
    if (event?.target) {
      event.target.value = clean;
    }
    this.missingAadhaarInputs[key] = clean;
    this.missingAadhaarErrors[key] = '';
    this.missingAadhaarDuplicateFlags[key] = false;

    if (clean.length === 12) {
      this.verifyMissingAadhaar(item);
    }
  }

  verifyMissingAadhaar(item: MissingAadhaarItem, onComplete?: (ok: boolean) => void): void {
    const key = this.getMissingRowKey(item);
    const aadhaar = trimString(this.missingAadhaarInputs[key]);

    this.missingAadhaarErrors[key] = '';
    this.missingAadhaarDuplicateFlags[key] = false;

    if (!aadhaar) {
      this.missingAadhaarErrors[key] = 'Aadhaar number is required.';
      if (onComplete) onComplete(false);
      return;
    }
    if (!/^\d{12}$/.test(aadhaar)) {
      this.missingAadhaarErrors[key] = 'Must be exactly 12 digits.';
      if (onComplete) onComplete(false);
      return;
    }

    const excludeQuarterId = item.table_from === 'data1' ? item.id : undefined;
    const excludeUserId = item.table_from !== 'data1' && item.userId ? item.userId : undefined;

    this.QuarterService.verifyAadhaar(
      aadhaar,
      (res: any) => {
        if (res && (res.message === 'exist' || res.status === false)) {
          const existingSource = res.source === 'user' ? 'User Account' : 'Quarter Master';
          const msg = `This Aadhaar number is already registered in ${existingSource}.`;
          this.missingAadhaarDuplicateFlags[key] = true;
          this.missingAadhaarErrors[key] = msg;
          this.toastr.error(msg, 'Already Registered');
          if (onComplete) onComplete(false);
          return;
        }
        this.missingAadhaarDuplicateFlags[key] = false;
        this.missingAadhaarErrors[key] = '';
        if (onComplete) onComplete(true);
      },
      excludeQuarterId,
      excludeUserId
    );
  }

  onMissingAadhaarFileSelected(item: MissingAadhaarItem, event: any): void {
    const key = this.getMissingRowKey(item);
    const files = event?.target?.files;
    if (!files || files.length === 0) return;

    const prepared = this.prepareAadhaarUploadFile(files[0], 'AADHAAR');
    if (!prepared) {
      if (event?.target) event.target.value = '';
      return;
    }

    this.missingAadhaarFiles[key] = prepared;
    if (this.missingAadhaarErrors[key] === 'Aadhaar Card upload is required.') {
      this.missingAadhaarErrors[key] = '';
    }
  }

  clearMissingAadhaarFile(item: MissingAadhaarItem): void {
    const key = this.getMissingRowKey(item);
    delete this.missingAadhaarFiles[key];
  }

  saveMissingAadhaar(item: MissingAadhaarItem): void {
    const key = this.getMissingRowKey(item);
    if (!item.canInsertAadhaar) {
      this.toastr.warning('No linked user account found for this record.', 'Cannot Save');
      return;
    }

    const aadhaar = trimString(this.missingAadhaarInputs[key]);
    if (!aadhaar) {
      this.missingAadhaarErrors[key] = 'Aadhaar number is required.';
      this.toastr.warning('Please enter 12-digit Aadhaar number.', 'Warning');
      return;
    }
    if (!/^\d{12}$/.test(aadhaar)) {
      this.missingAadhaarErrors[key] = 'Must be exactly 12 digits.';
      this.toastr.warning('Aadhaar number must be exactly 12 digits.', 'Warning');
      return;
    }
    if (this.missingAadhaarDuplicateFlags[key]) {
      this.toastr.error(this.missingAadhaarErrors[key] || 'This Aadhaar number is already registered.', 'Already Registered');
      return;
    }
    if (!this.missingAadhaarFiles[key] && !item.hasAadhaarDoc) {
      this.missingAadhaarErrors[key] = 'Aadhaar Card upload is required.';
      this.toastr.warning('Please upload Aadhaar Card.', 'Warning');
      return;
    }

    this.missingAadhaarSaving[key] = true;
    this.QuarterService.updateQuarterAadhaar(
      {
        table_from: item.table_from,
        id: item.id,
        userId: item.userId,
        aadhaar_number: aadhaar,
        file: this.missingAadhaarFiles[key] || null
      },
      (res: any) => {
        this.missingAadhaarSaving[key] = false;
        if (!res || res.status === false) {
          const errMsg = res?.message || 'Unable to save Aadhaar number.';
          this.missingAadhaarErrors[key] = errMsg;
          if (errMsg.toLowerCase().includes('already registered')) {
            this.missingAadhaarDuplicateFlags[key] = true;
          }
          this.toastr.error(errMsg, 'Error');
          return;
        }

        delete this.missingAadhaarInputs[key];
        delete this.missingAadhaarFiles[key];
        delete this.missingAadhaarErrors[key];
        delete this.missingAadhaarDuplicateFlags[key];
        this.toastr.success(res.message || 'Aadhaar details saved successfully.', 'Saved');
        this.loadData();
      }
    );
  }

  openDuplicateRecord(rec: QuarterDuplicateRecord): void {
    const matched = (this.mergedData || []).find(
      (item: any) => item.table_from === rec.table_from && String(item.id) === String(rec.id)
    );
    this.showRequestUpdateModal(matched || { ...rec });
  }

  getSourceLabel(tableFrom?: string | null, sourceLabel?: string | null): string {
    return formatQuarterSourceLabel(tableFrom, sourceLabel);
  }


  department = () => {
    let requestObject = {};
    this.QuarterService.getDepartment(requestObject, (callback: any) => {
      // console.log(callback);
      this.departmentName = callback;
    });
  }




  location = () => {
    let requestObject = {};
    this.QuarterService.getLocation(requestObject, (callback: any) => {
      this.locationData = Array.isArray(callback)
        ? callback.filter((loc: any) => loc && loc.status !== '0' && loc.status !== 0)
        : [];
      console.log("hhhhhhhh", this.locationData);
    });
  }

  // for quarter apply

  setQuarterLocation() {
    this.qtr.sec_id = "";
    this.qtr.type = "";
    this.sectorData = [];
    this.checkQuarterDuplicate('add');
    if (!this.qtr.loc_id) {
      return;
    }
    this.QuarterService.getSectorData(this.qtr.loc_id, (callback: any) => {
      this.sectorData = Array.isArray(callback) ? callback : [];
    });
  }

  // for update 
  setQuarterLocationUpdate(){
    this.selectedQuarter.sec_id = "";
    this.filteredSectors = [];
    this.checkQuarterDuplicate('edit');
    if (!this.selectedQuarter.loc_id) {
      return;
    }
    this.QuarterService.getSectorData(this.selectedQuarter.loc_id, (callback: any) => {
      this.filteredSectors = Array.isArray(callback)
        ? callback.map((s: any) => ({ ...s, id: Number(s.id), locationId: Number(s.locationId) }))
        : [];
    });
  }



  // for filter


  setLocation() {
    if (!this.filter.loc_id) {
      this.sectorData = [];
      this.filter.sec_id = "";
      this.filter.type = "";
      return;
    }
    this.QuarterService.getSectorData(this.filter.loc_id, (callback: any) => {
      this.sectorData = callback || [];
      this.filter.sec_id = "";
      this.filter.type = "";
    });
  }

  setSector() {
    this.QuarterService.checkQuarter(this.filter.sec_id, (callback: any) => {
      this.quarterData = callback;
      this.filter.type = "";

      if (!Object.keys(callback).length) {
      } else {
      }
    })
  }



  



  //date convert for image

  convertDate() {
    var date = new Date();
    const year = date.getFullYear();
    const month = this.padZero(date.getMonth() + 1); // Month starts from 0
    const day = this.padZero(date.getDate());
    const hours = this.padZero(date.getHours());
    const minutes = this.padZero(date.getMinutes());
    const seconds = this.padZero(date.getSeconds());
    return `${year}${month}${day}${hours}${minutes}${seconds}`;
  }

  padZero(num: number): string {
    return num < 10 ? `0${num}` : `${num}`;
  }



  // Allotment order image select

  private prepareAadhaarUploadFile(file: File, prefix: string = 'AADHAAR'): File | null {
    const allowedTypes = ['pdf', 'jpeg', 'jpg', 'png'];
    const fileSizeLimit = 2 * 1024 * 1024; // 2 MB
    const fileExtension = (file.name.split('.').pop() || '').toLowerCase();

    if (!allowedTypes.includes(fileExtension)) {
      this.toastr.error('Only PDF, JPG, JPEG, or PNG files are allowed', 'Invalid File Type', {
        disableTimeOut: false
      });
      return null;
    }

    if (file.size > fileSizeLimit) {
      this.toastr.error('File size should be less than 2 MB', 'Error', {
        disableTimeOut: false
      });
      return null;
    }

    const newName = `${prefix}_${this.convertDate()}.${fileExtension}`;
    const blob = file.slice(0, file.size, file.type);
    return new File([blob], newName, { type: file.type });
  }

  onFileSelectedAddAadhaar(event: any): void {
    const files = event?.target?.files;
    if (!files || files.length === 0) return;

    const prepared = this.prepareAadhaarUploadFile(files[0], 'AADHAAR');
    if (!prepared) {
      if (event?.target) event.target.value = '';
      return;
    }

    this.uploadImageObject.addAadhaar = prepared;
    this.addAadhaarDocLabel = files[0].name;
  }

  onFileSelectedAllotment(event: any) {
    if (event.target.files.length > 0 && event.target.files[0].size <= 2 * 1024 * 1024) {
      this.uploadImageObject.allotment = event.target.files[0];
      const file = event.target.files[0];
      const fileName = file.name;
      const fileExtension = fileName.split('.').pop().toLowerCase();
      var name = "AO_" + this.convertDate() + "." + fileExtension;
      var blob = event.target.files[0].slice(0, event.target.files[0].size, event.target.files[0].type);
      var newFile = new File([blob], name, { type: event.target.files[0].type });
      this.uploadImageObject.image = newFile;
      this.allotment = this.uploadImageObject.allotment
        ? this.uploadImageObject.allotment["name"]
        : "Choose File";
    } else {
      this.toastr.error('Image size should be less than 2 MB', 'Error', {
        disableTimeOut: false
      });
    }
    return true;
  };



  checkAadhaarUnique(mode: 'add' | 'edit' = 'add') {
    const isEdit = mode === 'edit';
    const raw = isEdit ? this.selectedQuarter?.aadhaar_number : this.qtr?.aadhaar_number;
    const aadhaar = trimString(raw);

    if (isEdit) {
      this.editAadhaarError = '';
      this.isEditAadhaarExist = false;
    } else {
      this.aadhaarError = '';
      this.isAadhaarExist = false;
    }

    if (!aadhaar) {
      const msg = 'Aadhaar number is required.';
      if (isEdit) this.editAadhaarError = msg;
      else this.aadhaarError = msg;
      return;
    }

    if (!/^\d{12}$/.test(aadhaar)) {
      const msg = 'Aadhaar number must be exactly 12 digits.';
      if (isEdit) this.editAadhaarError = msg;
      else this.aadhaarError = msg;
      this.toastr.warning(msg, 'Warning');
      return;
    }

    const excludeQuarterId = isEdit && this.selectedQuarter.table_from === 'data1'
      ? this.selectedQuarter.id
      : undefined;

    this.QuarterService.verifyAadhaar(
      aadhaar,
      (res: any) => {
        if (res && (res.message === 'exist' || res.status === false)) {
          const dupMsg = 'This Aadhaar number is already registered.';
          if (isEdit) {
            this.isEditAadhaarExist = true;
            this.editAadhaarError = dupMsg;
          } else {
            this.isAadhaarExist = true;
            this.aadhaarError = dupMsg;
          }
          this.toastr.error(dupMsg, 'Already Registered');
        } else {
          if (isEdit) {
            this.isEditAadhaarExist = false;
            this.editAadhaarError = '';
          } else {
            this.isAadhaarExist = false;
            this.aadhaarError = '';
          }
        }
      },
      excludeQuarterId
    );
  }

  onAadhaarInput(event: any, mode: 'add' | 'edit' = 'add') {
    const raw = event.target.value || '';
    const clean = String(raw).replace(/\D/g, '').slice(0, 12);
    event.target.value = clean;

    if (mode === 'edit') {
      this.selectedQuarter.aadhaar_number = clean;
      if (clean.length === 12) {
        this.checkAadhaarUnique('edit');
      } else if (this.isEditAadhaarExist || this.editAadhaarError) {
        this.isEditAadhaarExist = false;
        this.editAadhaarError = '';
      }
      return;
    }

    this.qtr.aadhaar_number = clean;
    if (clean.length === 12) {
      this.checkAadhaarUnique('add');
    } else if (this.isAadhaarExist || this.aadhaarError) {
      this.isAadhaarExist = false;
      this.aadhaarError = '';
    }
  }

  checkQuarterDuplicate(mode: 'add' | 'edit' = 'add'): boolean {
    const isEdit = mode === 'edit';
    const occupiedOnly = (this.mergedData || []).filter((item: any) => !item.is_vacant);
    const match = findLocalQuarterDuplicate(
      occupiedOnly,
      isEdit
        ? {
            loc_id: this.selectedQuarter?.loc_id,
            sec_id: this.selectedQuarter?.sec_id,
            qrtr_type: this.selectedQuarter?.qrtr_type,
            qrtr_no: this.selectedQuarter?.qrtr_no,
            excludeTable: this.selectedQuarter?.table_from,
            excludeId: this.selectedQuarter?.id
          }
        : {
            loc_id: this.qtr?.loc_id,
            sec_id: this.qtr?.sec_id,
            qrtr_type: this.qtr?.type,
            qrtr_no: this.qtr?.qrtr_no
          }
    );

    if (match) {
      const allottee = trimString(match.allottee_name) || '-';
      const sourceName = this.getSourceLabel(match.table_from);
      const msg = `Duplicate quarter: already exists in ${sourceName} (ID ${match.id}, Allottee: ${allottee}, Qtr "${match.qrtr_no}").`;
      if (isEdit) {
        this.isEditDuplicateQuarterExist = true;
        this.editDuplicateQuarterError = msg;
      } else {
        this.isDuplicateQuarterExist = true;
        this.duplicateQuarterError = msg;
      }
      return true;
    }

    if (isEdit) {
      this.isEditDuplicateQuarterExist = false;
      this.editDuplicateQuarterError = '';
    } else {
      this.isDuplicateQuarterExist = false;
      this.duplicateQuarterError = '';
    }
    return false;
  }

  save() {
    let isValid = this.validateInputs();
    if (isValid) {
          this.isLodaing = true;
          this.spiner();
          const formData = new FormData();
          formData.append("allottee_name", this.qtr.allottee_name);
          formData.append("aadhaar_number", this.qtr.aadhaar_number);
          formData.append("dob", this.qtr.dob || "");
          formData.append("designation", this.qtr.designation);
          formData.append("department_id", this.qtr.department_id);
          formData.append("gMapLink", this.qtr.gMapLink);
          formData.append("qrtr_no", this.qtr.qrtr_no);
          formData.append("type", this.qtr.type);
          formData.append("loc_id", this.qtr.loc_id);
          formData.append("sec_id", this.qtr.sec_id);
          formData.append("qrtr_longitude", this.qtr.qrtr_longitude);
          formData.append("qrtr_letitude", this.qtr.qrtr_letitude);
          formData.append("file", this.uploadImageObject.image);
          if (this.uploadImageObject.addAadhaar) {
            formData.append("aadhaar_file", this.uploadImageObject.addAadhaar);
          }
          this.QuarterService.uploadAllotment(
            formData,
            this.acceptfileType, (response: any) => {
              this.isLodaing = false;
              this.returnMsg = response.message;
              this.uploadImageObject.image = "";
              this.isSaving = false;
              if(response.status == true){
                this.showButton = false;
                this.selectedQuarter.id = response.quarterId;
                this.uploadImageObject.addAadhaar = null;
                this.addAadhaarDocLabel = 'Choose File';
              }
              
              // this.getuserDataById();
              this.loadData();
            }
          );
    } else {
      this.isSaving = false;
    }

  }



  isAllowedFile = (file: any, callback: any) => {
    // // console.log("call", file.type);
    switch (file.type) {
      case "image/jpg":
      case "image/png":
      case "image/jpeg":
        return callback(true);
      default:
        return callback(false);
    }
  };


  validateInputs = () => {
    const allotteeName = trimString(this.qtr.allottee_name);
    if (!allotteeName) {
      this.toastr.warning('Please type allottee name.', 'Warning', {
        disableTimeOut: false
      });
      return false;
    }
    this.qtr.allottee_name = allotteeName;

    const aadhaar = trimString(this.qtr.aadhaar_number);
    if (!aadhaar) {
      this.toastr.warning('Please enter 12-digit Aadhaar number.', 'Warning');
      this.aadhaarError = 'Aadhaar number is required.';
      return false;
    }
    if (!/^\d{12}$/.test(aadhaar)) {
      this.toastr.warning('Aadhaar number must be exactly 12 digits.', 'Warning');
      this.aadhaarError = 'Aadhaar number must be exactly 12 digits.';
      return false;
    }
    if (this.isAadhaarExist) {
      this.toastr.error('This Aadhaar number is already registered.', 'Already Registered');
      return false;
    }
    this.qtr.aadhaar_number = aadhaar;

    if (!this.uploadImageObject.addAadhaar) {
      this.toastr.warning('Please upload Aadhaar Card.', 'Warning');
      return false;
    }

    const dobCheck = validateDobValue(this.qtr.dob, true, this.toastr);
    if (!dobCheck.valid) {
      return false;
    }
    this.qtr.dob = dobCheck.trimmedDob;

    const designation = trimString(this.qtr.designation);
    if (!designation) {
      this.toastr.warning('Please type designation.', 'Warning', {
        disableTimeOut: false
      });
      return false;
    }
    this.qtr.designation = designation;

    if (isBlankValue(this.qtr.department_id)) {
      this.toastr.warning('Please select department.', 'Warning', {
        disableTimeOut: false
      });
      return false;
    }

    const quarterValidation = validateQuarterFields(
      {
        loc_id: this.qtr.loc_id,
        sec_id: this.qtr.sec_id,
        qrtr_type: this.qtr.type,
        qrtr_no: this.qtr.qrtr_no,
        sectors: this.sectorData
      },
      this.toastr
    );
    if (!quarterValidation.valid) {
      return false;
    }
    this.qtr.qrtr_no = quarterValidation.trimmedQuarterNo;

    if (this.checkQuarterDuplicate('add')) {
      this.toastr.error(this.duplicateQuarterError, 'Duplicate Quarter');
      return false;
    }

    return true;
  }


  resetFreshForm(){
    this.qtr.allottee_name = "";
    this.qtr.aadhaar_number = "";
    this.qtr.dob = "";
    this.aadhaarError = "";
    this.isAadhaarExist = false;
    this.duplicateQuarterError = "";
    this.isDuplicateQuarterExist = false;
    this.qtr.designation = "";
    this.qtr.department_id = "";
    this.qtr.gMapLink = "";
    this.qtr.qrtr_no = "";
    this.qtr.type = "";
    this.qtr.loc_id = "";
    this.qtr.sec_id = "";
    this.qtr.qrtr_longitude = "";
    this.qtr.qrtr_letitude = "";
    this.allotment = "Choose File";
    this.addAadhaarDocLabel = "Choose File";
    this.photoLabels.aadhaar = 'Choose File';
    this.photoLabels.photo1 = 'Choose File',
    this.photoLabels.photo2 = 'Choose File',
    this.photoLabels.photo3 = 'Choose File',
    this.photoLabels.photo4 = 'Choose File'
    this.uploadImageObject.allotment = "";
    this.uploadImageObject.addAadhaar = null;
    this.uploadImageObject.aadhaar = null;
    this.uploadImageObject.imageFiles.aadhaar = null;
    this.uploadImageObject.photo1 = null;
    this.uploadImageObject.photo2 = null;
    this.uploadImageObject.photo3 = null;
    this.uploadImageObject.photo4 = null;

    this.showButton = true;
  }



  FilterChange(data: Event) {
    const value = (data.target as HTMLInputElement).value;
    if (this.dataSource) {
      this.dataSource.filter = value.trim().toLowerCase();
      if (this.dataSource.paginator) {
        this.dataSource.paginator.firstPage();
      }
    }
  }

  private applyTableFilters(): void {
    const filteredData = (this.apiResponse || []).filter((item: any) => {
      const matchLoc = !this.filter.loc_id || item.loc_id == this.filter.loc_id;
      const matchSec = !this.filter.sec_id || item.sec_id == this.filter.sec_id;
      const matchType = !this.filter.type || item.qrtr_type === this.filter.type;
      const matchDept = !this.filter.dept_id || item.department_id == this.filter.dept_id;
      const matchOcc =
        !this.filter.occupancy ||
        this.filter.occupancy === 'All' ||
        (this.filter.occupancy === 'Vacant' ? Boolean(item.is_vacant) : !item.is_vacant);
      return matchLoc && matchSec && matchType && matchDept && matchOcc;
    });

    this.dataSource = updateMatTableData(this.dataSource, filteredData, this.paginator, this.sort);
  }

  FilterChangeOccupancy($event: any) {
    this.applyTableFilters();
  }

  FilterChangeLocation($event: any) {
    this.filter.sec_id = '';
    this.filter.type = '';
    this.setLocation();
    this.applyTableFilters();
  }

  FilterChangeSector($event: any) {
    this.filter.type = '';
    this.applyTableFilters();
  }

  FilterChangeQrtrType($event: any) {
    this.applyTableFilters();
  }

  FilterChangeDepartment($event: any) {
    this.applyTableFilters();
  }

  resetFilter() {
    this.filter.sec_id = '';
    this.filter.type = '';
    this.filter.loc_id = '';
    this.filter.dept_id = '';
    this.filter.occupancy = 'Occupied';
    this.sectorData = [];

    this.loadData();
  }


  downloadPDF() {
    const tableBody = [
      ['S.No', 'Allottee Name', 'Department Name', 'Designation', 'Location Name', 'Sector Name', 'Quarter Type', 'Quarter Number', 'Status'],
      ...this.dataSource.data.map((item: any, index: number) => [
        index + 1,
        item.allottee_name || '',
        item.dept_name || '',
        item.designation || '',
        item.location_name || '',
        item.sctor_name || '',
        item.qrtr_type || '',
        item.qrtr_no || '',
        item.is_vacant ? 'Vacant' : 'Occupied'
      ])
    ];
  
    const docDefinition: any = {
      pageSize: 'A4',
      pageOrientation: 'landscape',
      pageMargins: [30, 40, 30, 40],
      content: [
        { text: 'Quarter Report', style: 'header' },
        {
          style: 'tableStyle',
          table: {
            headerRows: 1,
            widths: ['auto', '*', '*', '*', '*', '*', '*', '*', 'auto'], // 9 columns
            body: tableBody
          },
          layout: {
            fillColor: (rowIndex: number) => rowIndex === 0 ? '#CCCCCC' : null,
            hLineWidth: () => 0.5,
            vLineWidth: () => 0.5,
            hLineColor: () => '#aaa',
            vLineColor: () => '#aaa',
            paddingLeft: () => 8,
            paddingRight: () => 8,
            paddingTop: () => 4,
            paddingBottom: () => 4
          }
        }
      ],
      styles: {
        header: {
          fontSize: 18,
          bold: true,
          alignment: 'center',
          margin: [0, 0, 0, 20]
        },
        tableStyle: {
          margin: [0, 5, 0, 15],
          fontSize: 8
        }
      },
      footer: (currentPage: number, pageCount: number) => ({
        text: `Page ${currentPage} of ${pageCount}`,
        alignment: 'center',
        margin: [0, 10],
        fontSize: 9
      })
    };
  
    (pdfMake as any).createPdf(docDefinition).download('Quarter-Report.pdf');
  }

  resetForm() {
    this.qtr.qrtr_no = '';
    this.qtr.sec_id = '';
    this.qtr.loc_id = '';
    this.qtr.qrtr_letitude = '';
    this.qtr.qrtr_longitude = '';
    this.qtr.type = '';
  }



  showRequestUpdateModal(row: any) {
    console.log("Selected Quarter=", row);
    this.editAadhaarError = '';
    this.isEditAadhaarExist = false;
    this.editDuplicateQuarterError = '';
    this.isEditDuplicateQuarterExist = false;
    this.showVacateForm = false;
    this.isVacating = false;
    this.showHistorySection = false;
    this.unitHistoryList = [];
    this.uploadImageObject.aadhaar = null;
    this.uploadImageObject.imageFiles.aadhaar = null;
    this.photoLabels.aadhaar = 'Choose File';
    this.selectedQuarter = { aadhaar_number: '', aadhaar_doc: '', adhar: '', dob: '', ...row };
  }

  openVacatePrompt(): void {
    const today = new Date().toISOString().slice(0, 10);
    this.vacateForm = {
      vacated_at: today,
      vacant_remark: ''
    };
    this.showVacateForm = true;
    this.showHistorySection = false;
  }

  cancelVacatePrompt(): void {
    this.showVacateForm = false;
  }

  confirmVacateQuarter(): void {
    if (!this.vacateForm.vacated_at) {
      this.toastr.warning('Please select vacated date.', 'Warning');
      return;
    }
    this.isVacating = true;
    this.QuarterService.vacateQuarter(
      {
        historyId: this.selectedQuarter.history_id || null,
        table_from: this.selectedQuarter.table_from,
        id: Number(this.selectedQuarter.id),
        vacated_at: this.vacateForm.vacated_at,
        vacant_remark: this.vacateForm.vacant_remark
      },
      (res: any) => {
        this.isVacating = false;
        if (!res || res.status === false) {
          this.toastr.error(res?.message || 'Unable to mark quarter as vacant.', 'Error');
          return;
        }
        this.toastr.success(res.message || 'Quarter marked as Vacant.', 'Success');
        this.showVacateForm = false;
        const closeBtn = document.getElementById('updateModalClose');
        if (closeBtn) closeBtn.click();
        this.loadData();
      }
    );
  }

  toggleHistorySection(): void {
    if (this.showHistorySection) {
      this.showHistorySection = false;
      return;
    }
    const unitId = this.selectedQuarter?.quarter_unit_id;
    if (!unitId) {
      this.toastr.info('No unit history available until Location, Sector, Type, and Quarter No are assigned.', 'History');
      return;
    }
    this.showHistorySection = true;
    this.showVacateForm = false;
    this.unitHistoryLoading = true;
    this.QuarterService.getQuarterHistory(unitId, (res: any) => {
      this.unitHistoryLoading = false;
      if (!res || res.status === false) {
        this.toastr.error(res?.message || 'Unable to load quarter history.', 'Error');
        this.unitHistoryList = [];
        return;
      }
      this.unitHistoryList = Array.isArray(res.history) ? res.history : [];
    });
  }

  openReallotModal(row: any): void {
    const closeBtn = document.getElementById('updateModalClose');
    if (closeBtn) closeBtn.click();

    this.resetFreshForm();
    this.qtr.loc_id = row.loc_id || '';
    if (this.qtr.loc_id) {
      this.QuarterService.getSectorData(this.qtr.loc_id, (callback: any) => {
        this.sectorData = callback || [];
        this.qtr.sec_id = row.sec_id || '';
        this.checkQuarterDuplicate('add');
      });
    }
    this.qtr.type = row.qrtr_type || '';
    this.qtr.qrtr_no = row.qrtr_no || '';
    this.qtr.qrtr_longitude = row.qrtr_longitude || '';
    this.qtr.qrtr_letitude = row.qrtr_letitude || '';
    this.qtr.gMapLink = row.gMapLink || '';

    const openAddBtn = document.getElementById('openAddQuarterModalBtn');
    if (openAddBtn) {
      setTimeout(() => openAddBtn.click(), 180);
    }
  }

  deleteQuarter() {
    const requestObject = {
      qId: this.selectedQuarter.id,
      status: 0,
      table_from: this.selectedQuarter.table_from,
      userId: this.currentUser?.id
    };
    // // console.log("requestObject", requestObject);

    // this.toastr.error('Delete option is currently unavailable', 'Error', {
    //   disableTimeOut: false
    // });
    this.QuarterService.deleteQuarter(requestObject, (res: any) => {

      let ele: any = document.getElementById('updateModalClose');
      ele.click();

      this.loadData();
    });
  }




  updateQuarter(){
    let isValid = this.validateUpdateInputs();
    if(isValid){
        this.QuarterService.updateQuarter(this.selectedQuarter, (res: any) =>{
          if (!res || res.status === false || res.error) {
            this.isSaving = false;
            return;
          }
          this.returnMsg = res.message;
          this.location();
          this.isEditing = false;
          this.originalQuarter = null;
          this.editAadhaarError = '';
          this.isEditAadhaarExist = false;
          let ele:any = document.getElementById('updateModalClose');
          ele.click();
          this.isSaving = false;
          this.loadData();
        });
      }else{
        this.isSaving = false;
      }
  }
  


  validateUpdateInputs = () => {
    const allotteeName = trimString(this.selectedQuarter.allottee_name);
    if (!allotteeName) {
      this.toastr.warning('Please type allottee name.', 'Warning', {
        disableTimeOut: false
      });
      return false;
    }
    this.selectedQuarter.allottee_name = allotteeName;

    if (this.selectedQuarter.table_from === 'data1') {
      const aadhaar = trimString(this.selectedQuarter.aadhaar_number);
      if (!aadhaar) {
        this.toastr.warning('Please enter 12-digit Aadhaar number.', 'Warning');
        this.editAadhaarError = 'Aadhaar number is required.';
        return false;
      }
      if (!/^\d{12}$/.test(aadhaar)) {
        this.toastr.warning('Aadhaar number must be exactly 12 digits.', 'Warning');
        this.editAadhaarError = 'Aadhaar number must be exactly 12 digits.';
        return false;
      }
      if (this.isEditAadhaarExist) {
        this.toastr.error('This Aadhaar number is already registered.', 'Already Registered');
        return false;
      }
      this.selectedQuarter.aadhaar_number = aadhaar;

      if (!trimString(this.selectedQuarter.aadhaar_doc)) {
        if (this.uploadImageObject.imageFiles.aadhaar) {
          this.toastr.warning('Please click the upload button next to Aadhaar Card before updating.', 'Warning');
        } else {
          this.toastr.warning('Please upload Aadhaar Card.', 'Warning');
        }
        return false;
      }

      const dobCheck = validateDobValue(this.selectedQuarter.dob, true, this.toastr);
      if (!dobCheck.valid) {
        return false;
      }
      this.selectedQuarter.dob = dobCheck.trimmedDob;
    }

    const designation = trimString(this.selectedQuarter.designation);
    if (!designation) {
      this.toastr.warning('Please type designation.', 'Warning', {
        disableTimeOut: false
      });
      return false;
    }
    this.selectedQuarter.designation = designation;

    if (isBlankValue(this.selectedQuarter.department_id)) {
      this.toastr.warning('Please select department.', 'Warning', {
        disableTimeOut: false
      });
      return false;
    }

    const quarterValidation = validateQuarterFields(
      {
        loc_id: this.selectedQuarter.loc_id,
        sec_id: this.selectedQuarter.sec_id,
        qrtr_type: this.selectedQuarter.qrtr_type,
        qrtr_no: this.selectedQuarter.qrtr_no,
        sectors: this.filteredSectors
      },
      this.toastr
    );
    if (!quarterValidation.valid) {
      return false;
    }
    this.selectedQuarter.qrtr_no = quarterValidation.trimmedQuarterNo;

    if (this.checkQuarterDuplicate('edit')) {
      this.toastr.error(this.editDuplicateQuarterError, 'Duplicate Quarter');
      return false;
    }

    return true;
  }



  onPhotoSelected(event: any, field: string) {
    const allowedTypes = ['pdf', 'jpeg', 'jpg', 'png'];
  
    if (event.target.files.length > 0) {
      const file = event.target.files[0];
      const fileSizeLimit = 2 * 1024 * 1024; // 2 MB
  
      const fileName = file.name;
      const fileExtension = fileName.split('.').pop().toLowerCase();
  
      if (!allowedTypes.includes(fileExtension)) {
        this.toastr.error('Only PDF, JPG, JPEG, or PNG files are allowed', 'Invalid File Type', {
          disableTimeOut: false
        });
        return;
      }
  
      if (file.size > fileSizeLimit) {
        this.toastr.error('File size should be less than 2 MB', 'Error', {
          disableTimeOut: false
        });
        return;
      }
  
      const newName = `${field.toUpperCase()}_${this.convertDate()}.${fileExtension}`;
      const blob = file.slice(0, file.size, file.type);
      const renamedFile = new File([blob], newName, { type: file.type });
  
      this.uploadImageObject[field] = file;
      this.uploadImageObject.imageFiles[field] = renamedFile;
      this.photoLabels[field] = file.name;
    }
  }
  


  
// will delete if everything is ok

// photo4(){
//   if(this.uploadImageObject.imageFiles.photo4 != null){
//   this.isLodaing = true;
//   this.spiner();
//   const formData = new FormData();
//   formData.append("dbid", this.selectedQuarter.id);
//   formData.append("table_from", this.selectedQuarter.table_from);
//   formData.append("photo_number", "photo4");
//   formData.append("file", this.uploadImageObject.imageFiles.photo4);
//   this.QuarterService.updateQuarterWithPhotos(
//     formData,
//     this.acceptfileType, (response: any) => {
//       this.isLodaing = false;
//       this.returnMsg = response.message;
//       this.uploadImageObject.image = "";
//       this.isSaving = false;
      
//     }
//   );
// }else{
//   this.toastr.warning('Please select image', 'Warning', {
//     disableTimeOut: false
//   });
// }
// }

// allotmentOrder(){
//   this.isLodaing = true;
//   this.spiner();
//   const formData = new FormData();
//   formData.append("dbid", this.selectedQuarter.id);
//   formData.append("table_from", this.selectedQuarter.table_from);
//   formData.append("photo_number", "AO");
//   formData.append("file", this.uploadImageObject.imageFiles.Allot);
//   this.QuarterService.updateQuarterWithPhotos(
//     formData,
//     this.acceptfileType, (response: any) => {
//       this.isLodaing = false;
//       this.returnMsg = response.message;
//       this.uploadImageObject.image = "";
//       this.isSaving = false;
      
//     }
//   );
// }

allotmentOrder() {
  this.uploadPhoto("Allot");
}

uploadAadhaarDoc() {
  this.uploadPhoto("aadhaar");
}

photo1() {
  this.uploadPhoto("photo1");
}

photo2() {
  this.uploadPhoto("photo2");
}

photo3() {
  this.uploadPhoto("photo3");
}

photo4() {
  this.uploadPhoto("photo4");
}

private uploadPhoto(photoKey: string) {
  const file = this.uploadImageObject.imageFiles[photoKey];

  if (file != null) {
    this.isLodaing = true;
    this.spiner();

    const formData = new FormData();
    formData.append("dbid", this.selectedQuarter.id);
    formData.append("userId", this.selectedQuarter.userId);
    formData.append("photo_number", photoKey);
    formData.append("file", file);

    // Decide API
    let apiCall;
    if (this.selectedQuarter.table_from === 'data1') {
      apiCall = this.QuarterService.updateQuarterWithPhotos;
    } else if (this.selectedQuarter.table_from === 'data3') {
      apiCall = this.QuarterService.updateQuarterAllotedPhoto;
    } else {
      this.isLodaing = false;
      this.toastr.error('Invalid table source', 'Error');
      return;
    }

    apiCall.call(this.QuarterService, formData, this.acceptfileType, (response: any) => {
      this.isLodaing = false;
      this.returnMsg = response.message;
      this.uploadImageObject.image = "";
      this.isSaving = false;
      if (response && response.status && photoKey === 'aadhaar' && response.filename) {
        this.selectedQuarter.aadhaar_doc = response.filename;
        this.uploadImageObject.aadhaar = null;
        this.uploadImageObject.imageFiles.aadhaar = null;
        this.photoLabels.aadhaar = 'Choose File';
      }
      this.loadData();
    });

  } else {
    this.toastr.warning('Please select image', 'Warning', { disableTimeOut: false });
  }
}




updateFreshQuarter(){
    let isValid = this.validateUpdateInputs();
    console.log("dataaaaaaaaaaaaaa",this.selectedQuarter);
    
    if(isValid){
        this.QuarterService.updateFreshQuarter(this.selectedQuarter, (res: any) =>{
          if (!res || res.status === false || res.error) {
            this.isSaving = false;
            return;
          }
          this.returnMsg = res.message;
          // // console.log("lllllllllll",this.returnMsg);
          this.location();
          // let ele:any = document.getElementById('updateModalClose');
          // ele.click();
          this.isSaving = false;
          this.loadData();
          this.isEditing = false;
          this.originalQuarter = null;
        });
      }else{
        this.isSaving = false;
      }
      // this.closeUpdateModal();
      // this.loadData();
  }



  // this is not in use
  
  updateQuarterAllotment(){
    let isValid = this.validateUpdateInputs();
    console.log("dataaaaaaaaaaaaaa",this.selectedQuarter);
    
    if(isValid){
        this.QuarterService.updateQuarterAllotment(this.selectedQuarter, (res: any) =>{
          if (!res || res.status === false || res.error) {
            this.isSaving = false;
            return;
          }
          this.returnMsg = res.message;
          // // console.log("lllllllllll",this.returnMsg);
          this.location();
          // let ele:any = document.getElementById('updateModalClose');
          // ele.click();
          this.isEditing = false;
          this.originalQuarter = null;
          this.isSaving = false;
          this.loadData();
        });
      }else{
        this.isSaving = false;
      }
      // this.closeUpdateModal();
      // this.loadData();
  }
}
