export class VersionDto {
  /**
   * iOS 최소 버전(x.y.z)
   * @example 1.0.0
   */
  ios_min_version: string;
  /**
   * iOS 최신 버전
   * @example 1.0.0
   */
  ios_latest_version: string;
  /**
   * Android 최소 버전
   * @example 1.0.0
   */
  aos_min_version: string;
  /**
   * Android 최신 버전
   * @example 1.0.0
   */
  aos_latest_version: string;
}
