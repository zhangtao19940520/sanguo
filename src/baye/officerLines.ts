/* 原版武将台词：逐字取自 9588 真原版 STRING_CONST（docs/源码分析/data/strings.json），
   与 iBaye 移植版 strcnt.c 核对一致。
   - 招降成功：固定句 STR_WONP（9588 aftermath.c:403-411 / iBaye citycmdd.c WonPersonNoet）。
   - 搜索得将：P_SAY_STR13–16 随机 4 选 1（9588 domestic.c:83-102 / iBaye citycmd.c:210-219）。
   - 搜索访到被拒：P_SAY_STR17–20 随机 4 选 1（同上 recruitment_result==2 分支）。
   选句为纯表现层随机（Math.random）：不消耗游戏 RNG、不入存档、不写日志，
   与 OrderReport「纯表现层」约定一致；台词回报说话人为武将本人。 */
export const surrenderJoinLine = "我愿加入，为主公效力！";
export const searchJoinLines: readonly string[] = [
  "某愿效死忠。",
  "在下不才，蒙明公不弃，愿效犬马之劳。",
  "某虽不才，愿为主公效劳。",
  "请主公期待我的表现吧。",
];
export const searchRefuseLines: readonly string[] = [
  "只凭你我交情，不足以讨论天下大事，请回吧。",
  "什么鸡鸣狗盗之徒，也想让我为你效力？",
  "某的能力还不足以担当重任，足下另请高明吧。",
  "比在下高明之士众多，明公何必舍良才择朽木？",
];
export const pickLine = (lines: readonly string[]): string =>
  lines[Math.floor(Math.random() * lines.length)];

/* 道具操作的原创台词，仅用于即时回报。 */
export const rewardLines: readonly string[] = [
  "多谢主公赏赐！末将定当竭力报效。",
  "得此宝物，如虎添翼！定不负主公厚望。",
  "主公如此厚待，末将铭记于心！",
  "哈哈，有了这件宝物，且看我大显身手！",
  "谢主公！这份恩情，末将来日必报。",
];
export const confiscateLines: readonly string[] = [
  "这……既是主公之命，末将不敢不从。",
  "唉，陪我征战许久的宝物，就这样收回了……",
  "末将究竟做错了什么，竟要收回此物？",
  "哼！宝物可以拿走，我的本事可拿不走。",
  "罢了，主公既有安排，末将遵命便是。",
];
export const rulerRewardLines: readonly string[] = [
  "好宝物，正可助我一臂之力。",
  "得此宝物，何愁大业不成！",
  "哈哈，此物与我正相称！",
];
export const rulerConfiscateLines: readonly string[] = [
  "此物暂且收起，留待日后再用。",
  "宝物各有用处，先交回库中吧。",
  "且将此物收好，日后自有安排。",
];

export const playerTurnLines: readonly string[] = [
  "主公，新的一月已至，请定夺本月方略。",
  "禀主公，诸事已备，可开始筹谋本月政务。",
  "主公，天下局势瞬息万变，还请早作谋划。",
  "新月伊始，文武诸事皆候主公调遣。",
  "主公，将士们已整装待命，请示下一步方略。",
];

/* 战场台词：9588 资源库 bank1 39–44（strings.json iface 段）≡ iBaye pstring.c:54-59。
   升级 / 击溃各随机 3 选 1（9588 field.c:510-567 / iBaye Fight.c:1279-1318）。
   原版每将一次 rand%3 供升级与击溃共用；web 按事件独立选句（纯表现层，不入事件数据）。
   战场「击溃」= 兵力归零武将存活，台词为撤退口吻。 */
export const battleLevelUpLines: readonly string[] = [
  "随着能力的提升，我也应该有更好的表现吧！",
  "哈哈……，知道我的厉害了吧！哟哟哟……",
  "早就说过，我是无敌的嘛！怎么就没人肯信呢？",
];
export const battleDefeatLines: readonly string[] = [
  "就这点兵力，实在无法再战下去，只好先撤退了。",
  "谋事在人，成事在天。我已尽力。时也？命也？",
  "为什么受伤的总是我？我不甘心，我不甘心！",
];
