import type { LocaleId, TranslationParams } from "./types";

const LOCALE_ORDER: readonly LocaleId[] = ["en", "zh-CN", "zh-TW", "ja", "ko", "es", "fr", "de"];

type Tuple8 = readonly [string, string, string, string, string, string, string, string];

const MICRO_LABELS = {
  filterRows: [
    "Filter rows...",
    "筛选行...",
    "篩選列...",
    "行を絞り込み...",
    "행 필터...",
    "Filtrar filas...",
    "Filtrer les lignes...",
    "Zeilen filtern...",
  ],
  exportDb: [
    "Export .db",
    "导出 .db",
    "匯出 .db",
    ".db 出力",
    ".db 내보내기",
    "Exportar .db",
    "Exporter .db",
    ".db export.",
  ],
  clearTable: [
    "Clear Table",
    "清空表",
    "清空資料表",
    "テーブル空化",
    "테이블 비우기",
    "Vaciar tabla",
    "Vider table",
    "Tabelle leeren",
  ],
  confirmClearTable: [
    'Delete ALL rows in "{table}"?',
    '确认删除表 "{table}" 中的所有行？',
    '確認刪除資料表 "{table}" 中的所有列？',
    '"{table}" の全行を削除しますか？',
    '"{table}"의 모든 행을 삭제할까요?',
    '¿Eliminar TODAS las filas de "{table}"?',
    'Supprimer TOUTES les lignes de "{table}" ?',
    'ALLE Zeilen in "{table}" löschen?',
  ],
  clearedTable: [
    "Cleared {table}",
    "已清空 {table}",
    "已清空 {table}",
    "{table} をクリアしました",
    "{table} 비움 완료",
    "Tabla {table} vaciada",
    "Table {table} vidée",
    "{table} geleert",
  ],
  prevProcess: [
    "Prev PID {pid}",
    "上次进程 {pid}",
    "上次程序 {pid}",
    "前回 PID {pid}",
    "이전 PID {pid}",
    "PID ant. {pid}",
    "PID préc. {pid}",
    "Vorh. PID {pid}",
  ],
  prevCrash: [
    "Prev Crash",
    "上次进程",
    "上次程序",
    "前回クラッシュ",
    "이전 프로세스",
    "Proc. anterior",
    "Proc. préc.",
    "Vorh. Prozess",
  ],
  preCrashLogs: [
    "Pre-crash log tail ({count})",
    "崩溃前日志尾部 ({count})",
    "崩潰前日誌尾部 ({count})",
    "クラッシュ直前ログ ({count})",
    "크래시 직전 로그 ({count})",
    "Logs previos al fallo ({count})",
    "Logs avant crash ({count})",
    "Logs vor Absturz ({count})",
  ],
  sortHint: [
    "Click to sort",
    "点击排序",
    "點擊排序",
    "クリックで並び替え",
    "클릭하여 정렬",
    "Clic para ordenar",
    "Cliquer pour trier",
    "Zum Sortieren klicken",
  ],
  exportCsvTitle: [
    "Export page as CSV",
    "导出当前页 CSV",
    "匯出目前頁 CSV",
    "現在ページをCSV出力",
    "현재 페이지 CSV 출력",
    "Exportar página CSV",
    "Exporter page CSV",
    "Seite als CSV",
  ],
  exportJsonTitle: [
    "Export page as JSON",
    "导出当前页 JSON",
    "匯出目前頁 JSON",
    "現在ページをJSON出力",
    "현재 페이지 JSON 출력",
    "Exportar página JSON",
    "Exporter page JSON",
    "Seite als JSON",
  ],
} as const satisfies Record<string, Tuple8>;

export type MicroLabelKey = keyof typeof MICRO_LABELS;

export function ml(locale: LocaleId, key: MicroLabelKey, params?: TranslationParams): string {
  const idx = LOCALE_ORDER.indexOf(locale);
  const entry = MICRO_LABELS[key];
  const tpl = entry[Math.max(idx, 0)] ?? entry[0];
  if (!params) {
    return tpl;
  }
  return tpl.replace(/\{(\w+)\}/g, (match, name: string) => {
    const val = params[name];
    return val === undefined ? match : String(val);
  });
}
