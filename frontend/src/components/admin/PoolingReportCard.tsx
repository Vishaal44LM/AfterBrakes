import { useState } from 'react';

export interface AdminPoolingReport {
  id: string;
  reasonLabel: string;
  note?: string;
  reporterName: string;
  reporterEmail?: string;
  reportedUserId: string;
  reportedEmail?: string;
  reportedName: string;
  reportedRole: 'host' | 'passenger';
  reportsAgainst: number;
  from: string;
  to: string;
  date: string;
  time: string;
  messages: Array<{ senderName: string; senderRole: 'host' | 'passenger'; text: string; createdAt: string }>;
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
}

interface PoolingReportCardProps {
  report: AdminPoolingReport;
  saving: boolean;
  onResolve: () => void;
  onTerminate: () => void;
}

const RECENT = 3;

function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function rideDay(date: string): string {
  const day = new Date(`${date}T00:00:00`);
  return Number.isNaN(day.getTime()) ? date : day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function PoolingReportCard({ report, saving, onResolve, onTerminate }: PoolingReportCardProps) {
  const isOpen = report.status === 'OPEN';
  const [expanded, setExpanded] = useState(isOpen);
  const [showAll, setShowAll] = useState(false);
  const messages = showAll ? report.messages : report.messages.slice(-RECENT);
  const hidden = report.messages.length - messages.length;

  return (
    <article className="w-full bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-sm">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(v => !v)}
        className="w-full px-4 pt-4 pb-3.5 flex items-start justify-between gap-3 text-left cursor-pointer"
      >
        <span className="min-w-0">
          <span className={`block text-base font-bold tracking-tight truncate ${isOpen ? 'text-white' : 'text-gray-300'}`}>
            {report.reportedName}
          </span>
          <span className={`block text-xs mt-0.5 ${isOpen ? 'text-gray-200' : 'text-gray-400'}`}>{report.reasonLabel}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[11px] text-gray-400 leading-6">{timeAgo(report.createdAt)}</span>
          {report.reportsAgainst > 1 && (
            <span className="block text-[11px] font-semibold text-red-300">{report.reportsAgainst} reports</span>
          )}
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4">
          {report.note && (
            <p className="text-sm text-white leading-relaxed break-words whitespace-pre-wrap mb-4">&ldquo;{report.note}&rdquo;</p>
          )}

          {report.messages.length > 0 ? (
            <div className="space-y-1.5 max-h-72 overflow-y-auto overscroll-contain">
              {hidden > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="block mx-auto pb-1.5 text-[11px] font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer"
                >
                  Show {hidden} earlier {hidden === 1 ? 'message' : 'messages'}
                </button>
              )}
              {messages.map((m, i) => {
                const fromReported = m.senderRole === report.reportedRole;
                return (
                  <div key={`${m.createdAt}-${i}`} className={`flex ${fromReported ? 'justify-start' : 'justify-end'}`}>
                    <p
                      aria-label={`${fromReported ? report.reportedName : report.reporterName}: ${m.text}`}
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed text-white break-words ${
                        fromReported ? 'bg-[#26262C] rounded-bl-sm' : 'bg-[#2B5CE0] rounded-br-sm'
                      }`}
                    >
                      {m.text}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-gray-400">They haven&apos;t messaged each other.</p>
          )}

          <dl className="mt-4 pt-3.5 border-t border-gray-800 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
            <dt className="text-gray-400">Ride</dt>
            <dd className="text-gray-200 text-right break-words">
              {report.from.split(',')[0]} → {report.to.split(',')[0]}, {rideDay(report.date)}, {report.time}
            </dd>
            <dt className="text-gray-400">{report.reportedRole === 'host' ? 'Host' : 'Rider'}</dt>
            <dd className="text-gray-200 text-right break-all">{report.reportedEmail || report.reportedName}</dd>
            <dt className="text-gray-400">Reported by</dt>
            <dd className="text-gray-200 text-right break-words">
              {report.reporterName}
              {report.reporterEmail && <span className="block text-gray-400 break-all">{report.reporterEmail}</span>}
            </dd>
          </dl>

          {isOpen && (
            <div className={`mt-4 grid gap-2 ${report.reportedEmail ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {report.reportedEmail && (
                <button
                  type="button"
                  onClick={onTerminate}
                  className="w-full py-2.5 rounded-xl border border-gray-700 hover:bg-red-600 hover:border-red-600 text-red-300 hover:text-white text-xs font-bold transition-colors active:scale-[0.98] cursor-pointer"
                >
                  Terminate
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={onResolve}
                className="w-full py-2.5 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Resolve'}
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
