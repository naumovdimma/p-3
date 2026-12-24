import { useState, useMemo, useCallback, useEffect } from 'react';
import { useSearchParams } from '@/lib/router-compat';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Search, Filter, UserPlus, MoreHorizontal, ArrowUpDown, Mail, Phone, Loader2,
  MessageCircle, Send, Globe, ExternalLink, Users, Inbox, RefreshCw, CheckCircle, Database, CalendarDays, List,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { contactValuesList } from '@/lib/contact-values';
import { getLeads, getManagers } from '@/services/leads-data';
import type { Lead, LeadChannel } from '@/types/lead';
import { CHANNEL_LABELS, STATUS_LABELS, LEAD_STATUS_COLORS, PIPELINE_STAGES, isActiveLeadStage } from '@/types/lead';
import { LeadDetailSheet } from './LeadDetailSheet';
import { NewLeadModal } from './NewLeadModal';
import { ProjectSheet } from '@/components/project/LazyProjectSheet';
import { projectsApi } from '@/services/api';
import type { Project } from '@/types/project';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { toast } from 'sonner';
import { LeadCalendarView } from './LeadCalendarView';

const channelIcons: Record<LeadChannel, React.ReactNode> = {
  email: <Mail size={14} />,
  phone: <Phone size={14} />,
  cold_call: <Phone size={14} />,
  whatsapp: <MessageCircle size={14} />,
  telegram: <Send size={14} />,
  website_form: <Globe size={14} />,
  old_client: <Users size={14} />,
  manager_database: <Database size={14} />,
};

const statusColors = LEAD_STATUS_COLORS;

type SortField = 'created_at' | 'client_name' | 'status';
type LeadView = 'list' | 'calendar';

export function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [leadsLoadError, setLeadsLoadError] = useState(false);
  const [leadsLoadAttempt, setLeadsLoadAttempt] = useState(0);
  const [managersList, setManagersList] = useState<{ id: string; name: string }[]>([]);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [view, setView] = useState<LeadView>('list');
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [assignDialogLead, setAssignDialogLead] = useState<Lead | null>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [openProject, setOpenProject] = useState<Project | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLeadsLoading(true);
      setLeadsLoadError(false);
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const data = await getLeads();
          if (active) {
            setLeads(data);
            setLeadsLoading(false);
          }
          return;
        } catch {
          if (attempt < 3) {
            await new Promise(resolve => globalThis.setTimeout(resolve, 500 * (attempt + 1)));
          }
        }
      }
      if (active) {
        setLeadsLoadError(true);
        setLeadsLoading(false);
      }
    };
    void load();
    getManagers().then(data => { if (active) setManagersList(data); }).catch(() => {});
    return () => { active = false; };
  }, [leadsLoadAttempt]);

  // Открытие лида по deep-link ?lead=ID
  useEffect(() => {
    const id = searchParams.get('lead');
    if (!id || leads.length === 0) return;
    const lead = leads.find(l => String(l.id) === id);
    if (lead) setSelectedLead(lead);
    setSearchParams({}, { replace: true });
  }, [leads, searchParams, setSearchParams]);


  const handleOpenProject = useCallback(async (projectId: string) => {
    const project = await projectsApi.getById(projectId);
    if (project) setOpenProject(project);
  }, []);

  const filtered = useMemo(() => {
    let result = [...leads];
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(l =>
        l.client_name.toLowerCase().includes(q) ||
        l.request_number.toLowerCase().includes(q) ||
        contactValuesList(l.client_phone, l.phones).some(value => value.toLowerCase().includes(q)) ||
        contactValuesList(l.client_email, l.emails).some(value => value.toLowerCase().includes(q))
      );
    }
    if (channelFilter !== 'all') result = result.filter(l => l.channel === channelFilter);
    if (statusFilter === 'active') result = result.filter(l => isActiveLeadStage(l.status) && l.status !== 'new');
    else if (statusFilter !== 'all') result = result.filter(l => l.status === statusFilter);
    result.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'created_at') cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      else if (sortField === 'client_name') cmp = a.client_name.localeCompare(b.client_name);
      else cmp = a.status.localeCompare(b.status);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return result;
  }, [leads, search, channelFilter, statusFilter, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const handleAssign = (lead: Lead, managerId: string) => {
    const mgr = managersList.find(m => m.id === managerId);
    if (!mgr) return;
    setLeads(prev => prev.map(l =>
      l.id === lead.id
        ? { ...l, assigned_manager_id: mgr.id, assigned_manager_name: mgr.name, status: l.status === 'new' ? 'called' : l.status, updated_at: new Date().toISOString() }
        : l
    ));
    setAssignDialogLead(null);
    toast.success(`Лид ${lead.request_number} назначен менеджеру ${mgr.name}`);
  };

  const handleReassign = (lead: Lead) => {
    setAssignDialogLead(lead);
  };

  const handleLeadUpdate = (updated: Lead) => {
    setLeads(prev => prev.map(l => l.id === updated.id ? updated : l));
    setSelectedLead(updated);
  };

  const stats = useMemo(() => ({
    total: leads.length,
    new: leads.filter(l => l.status === 'new').length,
    active: leads.filter(l => isActiveLeadStage(l.status) && l.status !== 'new').length,
    converted: leads.filter(l => l.status === 'converted').length,
  }), [leads]);

  const selectListStatus = (status: string) => {
    setStatusFilter(status);
    setView('list');
  };

  // Распределение по этапам воронки (для мини-визуализации).
  const funnel = useMemo(() =>
    PIPELINE_STAGES.map(stage => ({
      stage,
      label: STATUS_LABELS[stage],
      count: leadsLoading || leadsLoadError ? '—' : leads.filter(l => l.status === stage).length,
    })),
  [leads, leadsLoading, leadsLoadError]);

  const handleActivitiesChanged = useCallback(() => {
    setCalendarRefreshKey(value => value + 1);
  }, []);

  return (
    <div className="h-full min-h-0 flex flex-col overflow-hidden">
      {/* Stats strip */}
      <div className="px-3 sm:px-6 pt-3 sm:pt-5 pb-3 grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 shrink-0">
        {[
          { label: 'Всего лидов', value: leadsLoading || leadsLoadError ? '—' : stats.total, filter: 'all', icon: Users, iconColor: 'text-primary', bg: 'bg-primary/10' },
          { label: 'Новые', value: leadsLoading || leadsLoadError ? '—' : stats.new, filter: 'new', icon: Inbox, iconColor: 'text-[hsl(var(--status-info))]', bg: 'bg-[hsl(var(--status-info-bg))]' },
          { label: 'В работе', value: leadsLoading || leadsLoadError ? '—' : stats.active, filter: 'active', icon: RefreshCw, iconColor: 'text-[hsl(var(--status-warning))]', bg: 'bg-[hsl(var(--status-warning-bg))]' },
          { label: 'Сконвертированы', value: leadsLoading || leadsLoadError ? '—' : stats.converted, filter: 'converted', icon: CheckCircle, iconColor: 'text-[hsl(var(--status-success))]', bg: 'bg-[hsl(var(--status-success-bg))]' },
        ].map(s => (
          <Card key={s.label} className={cn('shadow-none transition-colors', statusFilter === s.filter && 'border-primary/50')}>
            <CardContent
              role="button"
              tabIndex={0}
              aria-pressed={statusFilter === s.filter}
              onClick={() => {
                if (s.filter === 'all') { setChannelFilter('all'); setSearch(''); }
                selectListStatus(s.filter);
              }}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  if (s.filter === 'all') { setChannelFilter('all'); setSearch(''); }
                  selectListStatus(s.filter);
                }
              }}
              className="flex cursor-pointer items-center gap-2 rounded-xl p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4 sm:p-5"
            >
              <div className={cn('w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0', s.bg)}>
                <s.icon size={18} className={s.iconColor} />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm text-muted-foreground leading-tight">{s.label}</p>
                <p className="text-lg sm:text-xl font-semibold mt-0.5 truncate">{s.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Funnel breakdown */}
      <div className="px-3 sm:px-6 pb-3 shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap pb-1 touch-pan-x">
          <span className="typo-descriptor text-muted-foreground mr-1 shrink-0">Воронка:</span>
          {funnel.map((f, i) => (
            <div key={f.stage} className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                aria-pressed={statusFilter === f.stage}
                onClick={() => selectListStatus(f.stage)}
                className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-shadow hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', LEAD_STATUS_COLORS[f.stage], statusFilter === f.stage && 'ring-2 ring-primary/40')}
              >
                {f.label}
                <span className="font-semibold">{f.count}</span>
              </button>
              {i < funnel.length - 1 && <span className="text-muted-foreground/50 text-xs">→</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="px-3 sm:px-6 pb-3 flex items-center gap-2 sm:gap-3 shrink-0 flex-wrap">
        <NewLeadModal onCreated={(lead) => setLeads(prev => [lead, ...prev])} />
        <div className="inline-flex shrink-0 rounded-lg bg-muted p-1 gap-1" role="group" aria-label="Вид базы лидов">
          <Button type="button" size="sm" variant={view === 'list' ? 'secondary' : 'ghost'} className="h-8 gap-1 px-2" aria-pressed={view === 'list'} onClick={() => setView('list')}>
            <List size={14} /> <span className="hidden sm:inline">Список</span>
          </Button>
          <Button type="button" size="sm" variant={view === 'calendar' ? 'secondary' : 'ghost'} className="h-8 gap-1 px-2" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>
            <CalendarDays size={14} /> <span className="hidden sm:inline">Календарь</span>
          </Button>
        </div>
        <div className="relative order-last w-full min-w-0 sm:order-none sm:w-auto sm:min-w-[200px] sm:flex-1 sm:max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Поиск по имени, номеру, телефону..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <Filter size={14} className="hidden shrink-0 text-muted-foreground sm:block" />
          <Select value={channelFilter} onValueChange={setChannelFilter}>
            <SelectTrigger className="h-9 min-w-0 flex-1 sm:w-[150px] sm:flex-none">
              <SelectValue placeholder="Канал" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все каналы</SelectItem>
              {Object.entries(CHANNEL_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 min-w-0 flex-1 sm:w-[160px] sm:flex-none">
              <SelectValue placeholder="Статус" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все статусы</SelectItem>
              <SelectItem value="active">В работе</SelectItem>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {leadsLoading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground" role="status" aria-live="polite">
          <Loader2 size={16} className="animate-spin" /> Загружаем список лидов…
        </div>
      ) : leadsLoadError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center" role="alert">
          <p className="text-sm text-destructive">Не удалось загрузить лиды. Записи не удалены — проверьте соединение и повторите загрузку.</p>
          <Button variant="outline" size="sm" onClick={() => setLeadsLoadAttempt(value => value + 1)}>
            <RefreshCw size={14} className="mr-1.5" /> Повторить загрузку
          </Button>
        </div>
      ) : view === 'calendar' ? (
        <LeadCalendarView
          leads={filtered}
          refreshKey={calendarRefreshKey}
          onOpenLead={setSelectedLead}
        />
      ) : (
      /* Lead list */
      <div className="flex-1 min-h-0 overflow-auto px-3 sm:px-6 pb-6">
        <div className="md:hidden space-y-2">
          {filtered.length === 0 && <Card className="p-8 text-center text-sm text-muted-foreground">Лиды не найдены</Card>}
          {filtered.map(lead => (
            <Card key={lead.id} className="p-3 shadow-none">
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded" onClick={() => setSelectedLead(lead)}>
                  <span className="block font-mono text-xs text-muted-foreground">{lead.request_number}</span>
                  <span className="mt-0.5 block truncate text-sm font-semibold">{lead.client_name}</span>
                  {contactValuesList(lead.client_phone, lead.phones).length > 0 && (
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {contactValuesList(lead.client_phone, lead.phones)[0]}
                      {contactValuesList(lead.client_phone, lead.phones).length > 1
                        ? ` · ещё ${contactValuesList(lead.client_phone, lead.phones).length - 1}`
                        : ''}
                    </span>
                  )}
                </button>
                <Badge variant="outline" className={`shrink-0 text-[11px] ${statusColors[lead.status]}`}>
                  {STATUS_LABELS[lead.status]}
                </Badge>
              </div>
              {lead.client_comment && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{lead.client_comment}</p>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {channelIcons[lead.channel]} {CHANNEL_LABELS[lead.channel]}
                </span>
                {lead.assigned_manager_name ? (
                  <span className="text-xs text-muted-foreground">{lead.assigned_manager_name}</span>
                ) : (
                  <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs text-primary" onClick={() => setAssignDialogLead(lead)}>
                    <UserPlus size={13} /> Назначить менеджера
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block min-h-full">
        <div className="border border-border rounded-xl overflow-hidden bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="w-[120px]">№ заявки</TableHead>
                <TableHead>
                  <button onClick={() => toggleSort('client_name')} className="flex items-center gap-1 hover:text-foreground transition-colors">
                    Клиент <ArrowUpDown size={14} />
                  </button>
                </TableHead>
                <TableHead className="w-[200px]">Комментарий</TableHead>
                <TableHead className="w-[120px]">Канал</TableHead>
                <TableHead className="w-[140px]">Агент</TableHead>
                <TableHead className="w-[160px]">Менеджер</TableHead>
                <TableHead className="w-[130px]">
                  <button onClick={() => toggleSort('status')} className="flex items-center gap-1 hover:text-foreground transition-colors">
                    Статус <ArrowUpDown size={14} />
                  </button>
                </TableHead>
                <TableHead className="w-[120px]">
                  <button onClick={() => toggleSort('created_at')} className="flex items-center gap-1 hover:text-foreground transition-colors">
                    Дата <ArrowUpDown size={14} />
                  </button>
                </TableHead>
                <TableHead className="w-[48px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                    Лиды не найдены
                  </TableCell>
                </TableRow>
              )}
              {filtered.map(lead => (
                <TableRow key={lead.id} className="group cursor-pointer" onClick={() => setSelectedLead(lead)}>
                  <TableCell className="font-mono text-xs">
                    <div>{lead.request_number}</div>
                    {lead.project_id && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleOpenProject(String(lead.project_id));
                        }}
                        className="mt-1 inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                      >
                        <ExternalLink size={10} />
                        Проект
                      </button>
                    )}
                  </TableCell>
                  <TableCell>
                    <div>
                      <div className="font-medium text-sm">{lead.client_name}</div>
                      {contactValuesList(lead.client_phone, lead.phones).length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {contactValuesList(lead.client_phone, lead.phones)[0]}
                          {contactValuesList(lead.client_phone, lead.phones).length > 1
                            ? ` · ещё ${contactValuesList(lead.client_phone, lead.phones).length - 1}`
                            : ''}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {lead.client_comment ? (
                      <span className="text-sm text-muted-foreground truncate block max-w-[200px]">{lead.client_comment}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5 text-xs">
                      {channelIcons[lead.channel]}
                      <span>{CHANNEL_LABELS[lead.channel]}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{lead.agent || <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell>
                    {lead.assigned_manager_name ? (
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-medium">
                          {lead.assigned_manager_name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <span className="text-sm">{lead.assigned_manager_name}</span>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs gap-1 text-primary hover:text-primary"
                        onClick={(e) => { e.stopPropagation(); setAssignDialogLead(lead); }}
                      >
                        <UserPlus size={14} />
                        Назначить
                      </Button>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`text-xs ${statusColors[lead.status]}`}>
                      {STATUS_LABELS[lead.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {(() => {
                      const d = new Date(lead.created_at);
                      return isNaN(d.getTime()) ? '—' : format(d, 'dd MMM yyyy', { locale: ru });
                    })()}
                  </TableCell>
                  <TableCell onClick={e => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity">
                          <MoreHorizontal size={14} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleReassign(lead)}>
                          <UserPlus size={14} className="mr-2" />
                          {lead.assigned_manager_name ? 'Перераспределить' : 'Назначить менеджера'}
                        </DropdownMenuItem>
                        {lead.project_id && (
                          <DropdownMenuItem onClick={() => void handleOpenProject(String(lead.project_id))}>
                            <ExternalLink size={14} className="mr-2" />
                            Открыть проект
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
      </div>
      )}

      {/* Assign dialog */}
      <Dialog open={!!assignDialogLead} onOpenChange={() => setAssignDialogLead(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {assignDialogLead?.assigned_manager_name ? 'Перераспределить лид' : 'Назначить менеджера'}
            </DialogTitle>
          </DialogHeader>
          {assignDialogLead && (
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-1">
                <div className="font-medium">{assignDialogLead.client_name}</div>
                <div className="text-muted-foreground">{assignDialogLead.request_number} · {CHANNEL_LABELS[assignDialogLead.channel]}</div>
                {assignDialogLead.assigned_manager_name && (
                  <div className="text-muted-foreground">Текущий менеджер: {assignDialogLead.assigned_manager_name}</div>
                )}
              </div>
              <div className="space-y-2">
                <div className="text-sm font-medium">Выберите менеджера:</div>
                {managersList.map(mgr => (
                  <Button
                    key={mgr.id}
                    variant={assignDialogLead.assigned_manager_id === mgr.id ? 'secondary' : 'outline'}
                    className="w-full justify-start h-10"
                    onClick={() => handleAssign(assignDialogLead, mgr.id)}
                    disabled={assignDialogLead.assigned_manager_id === mgr.id}
                  >
                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-medium mr-3">
                      {mgr.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    {mgr.name}
                    {assignDialogLead.assigned_manager_id === mgr.id && (
                      <span className="ml-auto text-xs text-muted-foreground">Текущий</span>
                    )}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Lead detail sheet */}
      <LeadDetailSheet
        lead={selectedLead}
        open={!!selectedLead}
        onOpenChange={(v) => { if (!v) setSelectedLead(null); }}
        onLeadUpdate={handleLeadUpdate}
        onActivitiesChanged={handleActivitiesChanged}
        onOpenProject={handleOpenProject}
      />

      {/* Project sheet */}
      <ProjectSheet
        project={openProject}
        open={!!openProject}
        onOpenChange={(v) => { if (!v) setOpenProject(null); }}
      />
    </div>
  );
}
