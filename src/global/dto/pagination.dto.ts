export class PaginationDto<T> {
  /**
   * 조건에 맞는 전체 개수
   * @example 30
   */
  total: number;
  /**
   * 요청한 페이지 번호
   * @example 0
   */
  offset: number;
  /**
   * 요청한 페이지 크기
   * @example 10
   */
  limit: number;
  /** 이 페이지의 항목 */
  list: T[];
}
