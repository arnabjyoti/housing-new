import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';

/**
 * Updates an existing MatTableDataSource (or creates one if uninitialized) while
 * keeping paginator and sort bindings intact and resetting to page 1 so total counts refresh.
 */
export function updateMatTableData<T>(
  currentSource: MatTableDataSource<T> | undefined,
  rows: T[],
  paginator?: MatPaginator,
  sort?: MatSort
): MatTableDataSource<T> {
  const source = currentSource ?? new MatTableDataSource<T>(rows);
  if (currentSource) {
    source.data = rows;
  }
  if (paginator && source.paginator !== paginator) {
    source.paginator = paginator;
  }
  if (sort && source.sort !== sort) {
    source.sort = sort;
  }
  if (source.paginator) {
    source.paginator.firstPage();
  }
  return source;
}
