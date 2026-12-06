import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface ActivityLogItem {
  id: number;
  actorId: number | null;
  actorName: string | null;
  actorRole: string | null;
  actorEmail: string | null;
  action: string;
  method: string | null;
  endpoint: string | null;
  targetId: string | null;
  description: string;
  outcome: 'Success' | 'Failed';
  httpStatus: number | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface ActivityLogSummary {
  totalAll: number;
  successCount: number;
  failedCount: number;
}

export interface ActivityLogListResponse {
  status: boolean;
  items: ActivityLogItem[];
  total: number;
  page: number;
  pageSize: number;
  summary: ActivityLogSummary;
}

export interface ActivityLogFilterParams {
  search?: string;
  outcome?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  pageSize: number;
}

@Injectable({
  providedIn: 'root'
})
export class ActivityLogsService {
  private readonly apiBase = `${environment.BASE_URL}/api/activity-logs`;

  constructor(private http: HttpClient) {}

  /**
   * Fetch paginated auto-generated activity logs matching the provided filters.
   */
  getLogs(filters: ActivityLogFilterParams): Observable<ActivityLogListResponse> {
    let params = new HttpParams()
      .set('page', String(filters.page))
      .set('pageSize', String(filters.pageSize));

    const optionalFields: Array<keyof Omit<ActivityLogFilterParams, 'page' | 'pageSize'>> = [
      'search',
      'outcome',
      'dateFrom',
      'dateTo'
    ];

    for (const key of optionalFields) {
      const value = filters[key];
      if (value && String(value).trim() !== '') {
        params = params.set(key, String(value).trim());
      }
    }

    return this.http.get<ActivityLogListResponse>(this.apiBase, { params });
  }
}
