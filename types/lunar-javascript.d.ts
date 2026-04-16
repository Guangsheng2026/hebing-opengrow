declare module 'lunar-javascript' {
  export class Solar {
    static fromDate(date: Date): Solar;
    getLunar(): Lunar;
    getXingZuo(): string;
  }

  export class Lunar {
    toString(): string;
    getYearInGanZhi(): string;
    getMonthInGanZhi(): string;
    getDayInGanZhi(): string;
    getYearShengXiao(): string;
    getDayYi(): string[];
    getDayJi(): string[];
    getDayLu(): string;
    getDayMa(): string;
    getDayJiShen(): string[];
    getDayXiongSha(): string[];
    getDayNineStar(): { getName(): string };
    getDayTaiShen(): string;
    getEightChar(): EightChar;
  }

  export class EightChar {
    getYear(): string;
    getMonth(): string;
    getDay(): string;
    getTime(): string;
  }
}
