import type { ReviewEvent, VersionState } from '@sku/core';
import { fmtDate } from '../lib/meta';

interface Props {
  state: VersionState;
  versionNo: number;
  errors: number;
  makers: string[];
  events: ReviewEvent[];
  /** is the person working here on the Category team, and did they make this version */
  checker: boolean;
  isMaker: boolean;
  /** the version that is live now, when this one is a change to it */
  liveNo: number | null;
}

type Status = 'todo' | 'current' | 'done' | 'blocked';

/** Make -> System check -> Category check -> Live, with who did what for this version. */
export function FlowSteps({ state, versionNo, errors, makers, events, checker, isMaker, liveNo }: Props) {
  const mine = events.filter((e) => e.version_no === versionNo);
  const last = (a: string) => mine.find((e) => e.action === a);          // events come newest first
  const sent = last('submitted'), back = last('rejected'), approved = last('published'), recalled = last('recalled');
  const sentBack = state === 'draft' && back && (!sent || back.created_at >= sent.created_at) && (!recalled || back.created_at >= recalled.created_at);
  const drafting = state === 'draft';

  const steps: { label: string; who: string; status: Status; detail: string }[] = [
    { label: 'Make', who: 'Maker: anyone', status: drafting ? 'current' : 'done',
      detail: makers.length ? makers.join(', ') : 'Not saved yet' },
    { label: 'System check', who: 'Checker: the system', status: drafting ? (errors ? 'blocked' : 'current') : 'done',
      detail: drafting ? (errors ? `${errors} to fix` : 'Passes. Ready to send') : 'Passed' },
    { label: 'Category check', who: 'Checker: Category team', status: state === 'in_review' ? 'current' : drafting ? 'todo' : 'done',
      detail: state === 'in_review'
        ? (checker && !isMaker ? 'Your turn to check' : `Waiting since ${fmtDate(sent?.created_at)}`)
        : drafting ? 'Next, after the system check' : approved ? `Approved by ${approved.actor}` : 'Approved' },
    { label: 'Live', who: 'In the live catalogue', status: state === 'published' ? 'done' : state === 'superseded' ? 'done' : 'todo',
      detail: state === 'published' ? `Since ${fmtDate(approved?.created_at)}` : state === 'superseded' ? 'Replaced by a newer version'
        : liveNo ? `v${liveNo} stays live until this is approved` : 'Not live yet' },
  ];

  return (
    <div className="flow-wrap">
      <ol className="flow-steps" aria-label="Maker-checker flow">
        {steps.map((s, i) => (
          <li key={s.label} className={`flow-step ${s.status} ${s.label === 'Live' && state === 'published' ? 'live' : ''}`}>
            <span className="flow-num">{s.status === 'done' ? '✓' : s.status === 'blocked' ? '!' : i + 1}</span>
            <span className="flow-text">
              <b>{s.label}</b>
              <span className="flow-who">{s.who}</span>
              <span className="flow-detail">{s.detail}</span>
            </span>
          </li>
        ))}
      </ol>
      {sentBack && back && (
        <div className="sent-back"><b>Sent back by {back.actor}</b>{back.comment ? `: ${back.comment}` : ''}<span className="small muted"> · {fmtDate(back.created_at)}</span></div>
      )}
    </div>
  );
}
