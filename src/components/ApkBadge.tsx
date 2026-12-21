import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, HelpCircle } from 'lucide-react';
import type { ApkStatusInfo } from '../types/fleet.ts';

interface ApkBadgeProps {
  status: ApkStatusInfo;
  compact?: boolean;
}

export function ApkBadge({ status, compact = false }: ApkBadgeProps) {
  const config = {
    verlopen: { icon: AlertOctagon, color: 'text-red-700', bg: 'bg-red-50' },
    kritiek: { icon: AlertTriangle, color: 'text-orange-700', bg: 'bg-orange-50' },
    waarschuwing: { icon: Clock, color: 'text-amber-700', bg: 'bg-amber-50' },
    info: { icon: Clock, color: 'text-sky-700', bg: 'bg-sky-50' },
    geldig: { icon: CheckCircle2, color: 'text-emerald-700', bg: 'bg-emerald-50' },
    onbekend: { icon: HelpCircle, color: 'text-slate-500', bg: 'bg-slate-100' },
  }[status.urgency];

  const Icon = config.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 ${config.color} ${compact ? 'text-xs' : 'text-xs px-2 py-0.5 rounded-md ' + config.bg}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? status.shortLabel : status.label}</span>
    </span>
  );
}
