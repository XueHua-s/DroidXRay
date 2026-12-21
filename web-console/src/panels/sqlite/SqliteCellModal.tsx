import { Badge, JsonCodeBlock, Modal } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";

export interface InspectedCell {
  column: string;
  columnType?: string;
  rowIndex: number;
  value: string;
  isNull: boolean;
}

export function SqliteCellModal({
  cell,
  onClose,
}: {
  cell: InspectedCell | null;
  onClose: () => void;
}) {
  const { locale, t } = useI18n();

  return (
    <Modal
      open={cell !== null}
      onClose={onClose}
      title={cell ? cell.column : ml(locale, "inspectCell")}
      subtitle={cell ? `Row #${cell.rowIndex + 1} · ${cell.value.length} chars` : undefined}
      maxWidth="max-w-2xl"
    >
      {cell && (
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            {cell.columnType && <Badge tone="info">{cell.columnType}</Badge>}
            <Badge tone="neutral">{cell.isNull ? "NULL" : `${cell.value.length} chars`}</Badge>
          </div>
          {cell.isNull ? (
            <div class="dm-code p-3 font-mono-tabular text-xs italic dm-text-muted">NULL</div>
          ) : (
            <JsonCodeBlock text={cell.value} maxHeight="max-h-[60vh]" />
          )}
          <div class="flex justify-end">
            <button type="button" onClick={onClose} class="dm-btn px-3 py-1.5 text-xs">
              {t("common.close")}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
