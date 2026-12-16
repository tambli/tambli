import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, Info, X } from 'lucide-react';

export interface InfoPopoverProps {
  text: string;
  title?: string;
}

export function InfoPopover({ text, title }: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setPinned(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setPinned((prev) => {
      const next = !prev;
      setOpen(next);
      return next;
    });
  };

  return (
    <span
      ref={wrapRef}
      className="mkp-info-wrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
    >
      <button
        type="button"
        className="mkp-info-btn"
        aria-label={title ? `Informações sobre ${title}` : 'Mais informações'}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={handleToggle}
      >
        <Info size={14} strokeWidth={1.85} aria-hidden="true" />
      </button>

      {open && (
        <span id={popoverId} role="tooltip" className="mkp-info-popover">
          {title && <strong className="mkp-info-popover-title">{title}</strong>}
          <span className="mkp-info-popover-text">{text}</span>
        </span>
      )}
    </span>
  );
}

export interface InfoNoticeProps {
  id: string;
  tone?: 'info' | 'warning';
  title: string;
  description?: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

const LONG_DESCRIPTION_THRESHOLD = 140;

function readDismissed(id: string): boolean {
  try {
    return window.sessionStorage.getItem(`mkp_notice_dismissed_${id}`) === '1';
  } catch {
    return false;
  }
}

function writeDismissed(id: string): void {
  try {
    window.sessionStorage.setItem(`mkp_notice_dismissed_${id}`, '1');
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function InfoNotice({
  id,
  tone = 'info',
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: InfoNoticeProps) {
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed(id));
  const [expanded, setExpanded] = useState(false);

  if (dismissed) return null;

  const isLong = Boolean(description && description.length > LONG_DESCRIPTION_THRESHOLD);
  const visibleDescription =
    description && isLong && !expanded
      ? `${description.slice(0, LONG_DESCRIPTION_THRESHOLD).trimEnd()}…`
      : description;

  const handleDismiss = () => {
    writeDismissed(id);
    setDismissed(true);
  };

  return (
    <div
      className={`mkp-notice mkp-notice--${tone}`}
      role={tone === 'warning' ? 'alert' : 'status'}
    >
      <div className="mkp-notice-body">
        <div className="mkp-notice-title">{title}</div>
        {visibleDescription && (
          <p className="mkp-notice-desc">{visibleDescription}</p>
        )}
        <div className="mkp-notice-footer">
          {isLong && (
            <button
              type="button"
              className="mkp-notice-toggle"
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? (
                <>
                  Ver menos <ChevronUp size={13} aria-hidden="true" />
                </>
              ) : (
                <>
                  Ver mais <ChevronDown size={13} aria-hidden="true" />
                </>
              )}
            </button>
          )}
          {actionLabel && actionTo && (
            <Link to={actionTo} className="mkp-notice-action">
              {actionLabel}
            </Link>
          )}
          {actionLabel && !actionTo && onAction && (
            <button
              type="button"
              className="mkp-notice-action"
              onClick={onAction}
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        className="mkp-notice-close"
        aria-label="Dispensar aviso"
        onClick={handleDismiss}
      >
        <X size={15} strokeWidth={1.85} aria-hidden="true" />
      </button>
    </div>
  );
}
