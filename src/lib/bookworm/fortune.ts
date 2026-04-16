/**
 * 书虫命理工具
 * 
 * 使用 lunar-javascript 库进行专业的命理计算
 * 只提供数据，不告诉书虫该怎么说
 */

import { Solar, Lunar } from 'lunar-javascript';

/**
 * 用户命理信息
 */
export interface UserFortune {
  // 基本信息
  zodiac: string;           // 生肖（如"龙"）
  constellation: string;    // 星座（如"白羊座"）
  
  // 八字
  bazi: {
    year: string;           // 年柱（如"甲辰"）
    month: string;          // 月柱
    day: string;            // 日柱
    time: string;           // 时柱（未知时用"未知"）
  };
  
  // 五行分析
  wuxing: {
    missing: string[];      // 缺的五行
    dominant: string;       // 主导五行
  };
}

/**
 * 今日黄历信息
 */
export interface TodayAlmanac {
  // 日期
  solarDate: string;        // 公历日期
  lunarDate: string;        // 农历日期
  ganzhi: {
    year: string;           // 年干支
    month: string;          // 月干支
    day: string;            // 日干支
  };
  
  // 黄历
  zodiac: string;           // 生肖年
  constellation: string;    // 今日星座
  yi: string[];             // 宜
  ji: string[];             // 忌
  jishen: string[];         // 吉神
  xiongsha: string[];       // 凶煞
  
  // 时辰宜忌
  luckyHours: string[];     // 吉时
}

/**
 * 从生日计算用户命理信息
 */
export function getUserFortune(birthday: string): UserFortune | null {
  try {
    const birthDate = new Date(birthday);
    const solar = Solar.fromDate(birthDate);
    const lunar = solar.getLunar();
    
    // 八字
    const bazi = lunar.getEightChar();
    
    // 五行
    const wuxingCount: Record<string, number> = {};
    
    [bazi.getYear(), bazi.getMonth(), bazi.getDay(), bazi.getTime()]
      .join('')
      .split('')
      .forEach(char => {
        const wx = getWuXingFromGan(char);
        if (wx) {
          wuxingCount[wx] = (wuxingCount[wx] || 0) + 1;
        }
      });
    
    // 找出缺失和主导五行
    const allWuxing = ['金', '木', '水', '火', '土'];
    const missing = allWuxing.filter(wx => !wuxingCount[wx]);
    const dominant = Object.entries(wuxingCount)
      .sort((a, b) => b[1] - a[1])[0]?.[0] || '土';
    
    return {
      zodiac: lunar.getYearShengXiao(),
      constellation: solar.getXingZuo(),
      bazi: {
        year: bazi.getYear(),
        month: bazi.getMonth(),
        day: bazi.getDay(),
        time: bazi.getTime() || '未知'
      },
      wuxing: {
        missing,
        dominant
      }
    };
  } catch (error) {
    console.error('[Fortune] 计算命理失败:', error);
    return null;
  }
}

/**
 * 获取今日黄历信息
 */
export function getTodayAlmanac(): TodayAlmanac {
  const today = new Date();
  const solar = Solar.fromDate(today);
  const lunar = solar.getLunar();
  
  // 获取吉时
  const luckyHours: string[] = [];
  const hours = lunar.getDayLu();
  if (hours) {
    luckyHours.push(hours);
  }
  
  return {
    solarDate: `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`,
    lunarDate: lunar.toString(),
    ganzhi: {
      year: lunar.getYearInGanZhi(),
      month: lunar.getMonthInGanZhi(),
      day: lunar.getDayInGanZhi()
    },
    zodiac: lunar.getYearShengXiao(),
    constellation: solar.getXingZuo(),
    yi: lunar.getDayYi() || [],
    ji: lunar.getDayJi() || [],
    jishen: lunar.getDayJiShen() || [],
    xiongsha: lunar.getDayXiongSha() || [],
    luckyHours
  };
}

/**
 * 根据天干获取五行
 */
function getWuXingFromGan(gan: string): string | null {
  const ganWuxing: Record<string, string> = {
    '甲': '木', '乙': '木',
    '丙': '火', '丁': '火',
    '戊': '土', '己': '土',
    '庚': '金', '辛': '金',
    '壬': '水', '癸': '水'
  };
  return ganWuxing[gan] || null;
}
