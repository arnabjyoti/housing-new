import { Component, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { updateMatTableData } from './table-filter';

@Component({
  standalone: true,
  imports: [MatTableModule, MatPaginatorModule],
  template: `
    <table mat-table [dataSource]="dataSource">
      <ng-container matColumnDef="id">
        <th mat-header-cell *matHeaderCellDef>ID</th>
        <td mat-cell *matCellDef="let row">{{ row.id }}</td>
      </ng-container>
      <tr mat-header-row *matHeaderRowDef="['id']"></tr>
      <tr mat-row *matRowDef="let row; columns: ['id'];"></tr>
    </table>
    <mat-paginator [pageSize]="10"></mat-paginator>
  `
})
class TestTableHostComponent {
  @ViewChild(MatPaginator, { static: true }) paginator!: MatPaginator;
  dataSource = new MatTableDataSource<{ id: number; loc_id: number; sec_id: number }>([]);
}

describe('updateMatTableData', () => {
  let fixture: ComponentFixture<TestTableHostComponent>;
  let host: TestTableHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestTableHostComponent, NoopAnimationsModule]
    }).compileComponents();

    fixture = TestBed.createComponent(TestTableHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('updates MatPaginator length and resets pageIndex across sequential Location -> Sector filters', async () => {
    const allRows = Array.from({ length: 300 }, (_, i) => ({
      id: i + 1,
      loc_id: i < 120 ? 1 : 2,
      sec_id: i < 15 ? 10 : 20
    }));

    host.dataSource = updateMatTableData(host.dataSource, allRows, host.paginator);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.paginator.length).toBe(300);

    host.paginator.pageIndex = 2;
    const locationFiltered = allRows.filter(r => r.loc_id === 1);
    host.dataSource = updateMatTableData(host.dataSource, locationFiltered, host.paginator);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.paginator.length).toBe(120);
    expect(host.paginator.pageIndex).toBe(0);

    const sectorFiltered = locationFiltered.filter(r => r.sec_id === 10);
    host.dataSource = updateMatTableData(host.dataSource, sectorFiltered, host.paginator);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.paginator.length).toBe(15);
    expect(host.paginator.pageIndex).toBe(0);
    expect(host.dataSource.data.length).toBe(15);

    const rangeLabel = fixture.nativeElement.querySelector('.mat-mdc-paginator-range-label')?.textContent?.trim();
    expect(rangeLabel).toContain('of 15');
  });
});
