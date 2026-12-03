/* 史实武将登场表（30 人，数据源自《三国志11》武将能力表）
 * 到达登场年份后，该武将以 hidden（隐居）状态进入登场城，需搜索发现。
 * 由 scripts/import-ro11.py 生成，勿手改数值。
 */
export interface DebutEntry {
  name: string;
  leadership: number;
  war: number;
  intelligence: number;
  politics: number;
  charm: number;
  year: number; // 登场年份（>= 剧本起点 194）
  city: string; // 登场城（须存在于 194 剧本）
}

export const officersDebut: DebutEntry[] = [
  { name: '诸葛瑾', leadership: 75, war: 34, intelligence: 81, politics: 89, charm: 90, year: 195, city: '吴' },
  { name: '孙权', leadership: 76, war: 67, intelligence: 80, politics: 89, charm: 95, year: 196, city: '吴' },
  { name: '顾雍', leadership: 43, war: 18, intelligence: 80, politics: 90, charm: 76, year: 197, city: '吴' },
  { name: '邓芝', leadership: 73, war: 52, intelligence: 81, politics: 85, charm: 88, year: 201, city: '宛' },
  { name: '凌统', leadership: 77, war: 89, intelligence: 55, politics: 40, charm: 71, year: 203, city: '吴' },
  { name: '曹彰', leadership: 82, war: 90, intelligence: 40, politics: 35, charm: 76, year: 204, city: '许昌' },
  { name: '郝昭', leadership: 89, war: 79, intelligence: 78, politics: 62, charm: 72, year: 204, city: '长安' },
  { name: '曹真', leadership: 87, war: 74, intelligence: 68, politics: 72, charm: 88, year: 204, city: '长安' },
  { name: '郭淮', leadership: 87, war: 78, intelligence: 81, politics: 75, charm: 77, year: 206, city: '天水' },
  { name: '马良', leadership: 46, war: 23, intelligence: 85, politics: 90, charm: 86, year: 206, city: '襄阳' },
  { name: '蒋琬', leadership: 78, war: 34, intelligence: 84, politics: 93, charm: 81, year: 207, city: '江陵' },
  { name: '费祎', leadership: 77, war: 30, intelligence: 83, politics: 92, charm: 83, year: 212, city: '江夏' },
  { name: '董允', leadership: 47, war: 28, intelligence: 78, politics: 91, charm: 79, year: 214, city: '江陵' },
  { name: '邓艾', leadership: 94, war: 87, intelligence: 89, politics: 81, charm: 70, year: 216, city: '宛' },
  { name: '夏侯霸', leadership: 79, war: 84, intelligence: 77, politics: 55, charm: 71, year: 216, city: '许昌' },
  { name: '王平', leadership: 83, war: 79, intelligence: 76, politics: 58, charm: 51, year: 216, city: '汉中' },
  { name: '诸葛恪', leadership: 72, war: 47, intelligence: 90, politics: 80, charm: 60, year: 217, city: '吴' },
  { name: '王双', leadership: 64, war: 88, intelligence: 19, politics: 22, charm: 27, year: 219, city: '许昌' },
  { name: '曹叡', leadership: 72, war: 52, intelligence: 82, politics: 82, charm: 88, year: 219, city: '洛阳' },
  { name: '夏侯玄', leadership: 54, war: 39, intelligence: 75, politics: 92, charm: 66, year: 222, city: '许昌' },
  { name: '司马师', leadership: 80, war: 64, intelligence: 88, politics: 82, charm: 78, year: 222, city: '洛阳' },
  { name: '姜维', leadership: 90, war: 89, intelligence: 90, politics: 67, charm: 80, year: 225, city: '天水' },
  { name: '司马昭', leadership: 76, war: 57, intelligence: 87, politics: 88, charm: 80, year: 225, city: '洛阳' },
  { name: '王濬', leadership: 81, war: 73, intelligence: 77, politics: 71, charm: 75, year: 225, city: '洛阳' },
  { name: '贾充', leadership: 54, war: 31, intelligence: 89, politics: 85, charm: 10, year: 231, city: '洛阳' },
  { name: '文鸯', leadership: 76, war: 91, intelligence: 60, politics: 32, charm: 63, year: 236, city: '许昌' },
  { name: '钟会', leadership: 82, war: 51, intelligence: 91, politics: 79, charm: 66, year: 239, city: '许昌' },
  { name: '陆抗', leadership: 91, war: 63, intelligence: 87, politics: 85, charm: 87, year: 240, city: '吴' },
  { name: '羊祜', leadership: 90, war: 64, intelligence: 84, politics: 87, charm: 89, year: 240, city: '襄阳' },
  { name: '杜预', leadership: 85, war: 30, intelligence: 85, politics: 80, charm: 81, year: 241, city: '长安' },
];
