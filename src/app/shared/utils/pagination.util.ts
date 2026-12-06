import { PaginationMeta } from '../../models/assets.models';
import { asRecord, readNumber } from './payload-parse.util';

/**
 * Đọc khối `pagination` của BE (`page`/`pageSize` 1-based). Thiếu trường thì lấy theo trang đã yêu cầu
 * và số dòng thực nhận để bộ phân trang không vỡ — không bịa thêm dữ liệu nghiệp vụ.
 */
export function readPaginationMeta(value: unknown, page: number, pageSize: number, count: number): PaginationMeta {
  const source = asRecord(value);
  const totalItems = readNumber(source, 'totalItems') || count;
  return {
    page: readNumber(source, 'page') || page,
    pageSize: readNumber(source, 'pageSize') || pageSize,
    totalItems,
    totalPages: readNumber(source, 'totalPages') || Math.max(1, Math.ceil(totalItems / pageSize)),
  };
}
