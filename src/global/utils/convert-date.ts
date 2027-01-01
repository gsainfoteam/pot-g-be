import { formatInTimeZone } from "date-fns-tz";
import { parseISO } from "date-fns";

export const parseSeoulDate = (date: string | Date): Date => {
  // 문자열이 아닌 값은 그대로 두어 @IsDate 가 400 으로 거절
  return typeof date === "string" ? parseISO(date) : date;
};

export const toDateFormatWithTimezone = (date: Date): string => {
  return formatInTimeZone(date, "Asia/Seoul", "yyyy-MM-dd'T'HH:mm:ssXXX");
};
