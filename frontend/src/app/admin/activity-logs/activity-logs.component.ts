import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterModule } from '@angular/router';
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';
import { ToastrService } from 'ngx-toastr';
import {
  ActivityLogItem,
  ActivityLogsService,
  ActivityLogSummary
} from './activity-logs.service';

@Component({
  selector: 'app-activity-logs',
  templateUrl: './activity-logs.component.html',
  styleUrls: ['./activity-logs.component.css'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    NgxSpinnerModule
  ]
})
export class ActivityLogsComponent implements OnInit {
  public readonly displayedColumns: string[] = [
    'sl',
    'createdAt',
    'actor',
    'action',
    'target',
    'description',
    'outcome',
    'view'
  ];

  public logs: ActivityLogItem[] = [];
  public totalItems = 0;
  public pageIndex = 0;
  public pageSize = 20;
  public isLoading = false;
  public currentUser: any = null;

  public summary: ActivityLogSummary = {
    totalAll: 0,
    successCount: 0,
    failedCount: 0
  };

  public filters = {
    search: '',
    outcome: '',
    dateFrom: '',
    dateTo: ''
  };

  public selectedLog: ActivityLogItem | null = null;

  constructor(
    private activityLogsService: ActivityLogsService,
    private router: Router,
    private toastr: ToastrService,
    private spinner: NgxSpinnerService
  ) {}

  ngOnInit(): void {
    this.currentUser = this.readCurrentUser();
    if (this.currentUser?.role !== 'admin' || this.currentUser?.accessKeyword !== 'SuperAdmin') {
      this.router.navigate(['/home']);
      return;
    }
    this.loadLogs();
  }

  private readCurrentUser(): any {
    try {
      const raw = localStorage.getItem('token');
      if (!raw) return null;
      let parsed = JSON.parse(raw);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed);
      }
      return parsed?.usr || null;
    } catch {
      return null;
    }
  }

  /**
   * Fetch paginated activity logs using current filter state.
   */
  loadLogs(): void {
    this.isLoading = true;
    this.spinner.show();

    this.activityLogsService
      .getLogs({
        ...this.filters,
        page: this.pageIndex + 1,
        pageSize: this.pageSize
      })
      .subscribe({
        next: (res) => {
          this.logs = Array.isArray(res?.items) ? res.items : [];
          this.totalItems = Number(res?.total || 0);
          if (res?.summary) {
            this.summary = res.summary;
          }
          this.isLoading = false;
          this.spinner.hide();
        },
        error: (err) => {
          this.isLoading = false;
          this.spinner.hide();
          this.toastr.error(err?.error?.message || 'Could not load activity logs.', 'Error');
        }
      });
  }

  applyFilters(): void {
    this.pageIndex = 0;
    this.loadLogs();
  }

  resetFilters(): void {
    this.filters = {
      search: '',
      outcome: '',
      dateFrom: '',
      dateTo: ''
    };
    this.pageIndex = 0;
    this.loadLogs();
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadLogs();
  }

  openViewModal(row: ActivityLogItem): void {
    this.selectedLog = row;
  }

  closeViewModal(): void {
    this.selectedLog = null;
  }
}
