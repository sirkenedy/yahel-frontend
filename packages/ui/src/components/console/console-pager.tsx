import { FlowButton } from '../flow/flow-button';

export interface ConsolePagerProps {
  /** 1-based. */
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  /** Names the controls: "Pagination". */
  label: string;
  /** "1–10 of 26". */
  rangeLabel: (from: number, to: number, total: number) => string;
  previousLabel: string;
  nextLabel: string;
  /** The buttons' names when their words are shorter: "Previous page", "Next page". */
  previousName?: string;
  nextName?: string;
}

/** Where a list is and Previous / Next, under a table. Shows nothing when everything fits on one page. */
export function ConsolePager({ page, pageSize, total, onPage, label, rangeLabel, previousLabel, nextLabel, previousName, nextName }: ConsolePagerProps) {
  if (total <= pageSize) return null;
  const last = Math.ceil(total / pageSize);
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav className="ws-console-pager" aria-label={label}>
      <span className="ws-console-pager__range" aria-live="polite">
        {rangeLabel(from, to, total)}
      </span>
      <span className="ws-console-pager__buttons">
        <FlowButton variant="quiet" size="small" aria-label={previousName} isDisabled={page <= 1} onPress={() => onPage(page - 1)}>
          {previousLabel}
        </FlowButton>
        <FlowButton variant="quiet" size="small" aria-label={nextName} isDisabled={page >= last} onPress={() => onPage(page + 1)}>
          {nextLabel}
        </FlowButton>
      </span>
    </nav>
  );
}
