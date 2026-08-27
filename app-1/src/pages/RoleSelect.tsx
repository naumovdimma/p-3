import { UserRole, ROLE_LABELS, ROLE_DESCRIPTIONS, useRole } from '@/contexts/RoleContext';
import {
  ShieldCheck, Crown, Briefcase, Wrench, Users, Calculator,
  ClipboardList, Compass, Package, Megaphone, UserCog,
  Gavel, Zap, LifeBuoy, HardHat,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ROLES: { key: UserRole; icon: typeof ShieldCheck }[] = [
  { key: 'director', icon: ShieldCheck },
  { key: 'deputy_director', icon: Crown },
  { key: 'chief_accountant', icon: Calculator },
  { key: 'accountant', icon: ClipboardList },
  { key: 'tech_director', icon: UserCog },
  { key: 'engineer', icon: Wrench },
  { key: 'head_manager', icon: Briefcase },
  { key: 'object_manager', icon: Users },
  { key: 'designer', icon: Compass },
  { key: 'supply', icon: Package },
  { key: 'tender_specialist', icon: Gavel },
  { key: 'commissioning_engineer', icon: Zap },
  { key: 'service_engineer', icon: LifeBuoy },
  { key: 'installation_team', icon: HardHat },
  { key: 'agent', icon: Megaphone },
];

export default function RoleSelect() {
  const { setRole } = useRole();

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="flex items-center justify-center gap-2.5 mb-2">
          <ShieldCheck size={28} className="text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">P-3</h1>
        </div>
        <p className="text-center text-muted-foreground mb-8 text-sm">
          Выберите роль для входа в систему
        </p>

        <div className="grid grid-cols-3 gap-3">
          {ROLES.map(({ key, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setRole(key)}
              className={cn(
                'group flex flex-col items-center gap-3 p-5 rounded-xl border border-border bg-card',
                'hover:border-primary/50 hover:shadow-md hover:shadow-primary/5 transition-all duration-200',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring'
              )}
            >
              <div className="w-11 h-11 rounded-xl bg-muted flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                <Icon size={20} className="text-muted-foreground group-hover:text-primary transition-colors" />
              </div>
              <div className="text-center">
                <div className="font-medium text-foreground text-sm">{ROLE_LABELS[key]}</div>
                <div className="text-xs text-muted-foreground mt-1 leading-tight">{ROLE_DESCRIPTIONS[key]}</div>
              </div>
            </button>
          ))}
        </div>

        <p className="text-center text-muted-foreground mt-6 text-xs">
          Временный выбор роли — в будущем роль будет определяться автоматически
        </p>
      </div>
    </div>
  );
}
