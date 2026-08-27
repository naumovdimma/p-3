import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ROLE_LABELS, ROLE_DESCRIPTIONS, type UserRole } from '@/contexts/RoleContext';
import {
  ShieldCheck, Crown, Calculator, ClipboardList, UserCog,
  Wrench, Briefcase, Users, Compass, Package, Megaphone,
  HardHat, Gavel, Zap, LifeBuoy, Settings,
} from 'lucide-react';

const roleIcons: Record<UserRole, React.ElementType> = {
  director: ShieldCheck,
  deputy_director: Crown,
  chief_accountant: Calculator,
  accountant: ClipboardList,
  tech_director: UserCog,
  engineer: Wrench,
  head_manager: Briefcase,
  object_manager: Users,
  designer: Compass,
  supply: Package,
  tender_specialist: Gavel,
  commissioning_engineer: Zap,
  service_engineer: LifeBuoy,
  installation_team: HardHat,
  admin: Settings,
  agent: Megaphone,
};

const roleColors: Record<UserRole, string> = {
  director: 'bg-destructive/10 text-destructive',
  deputy_director: 'bg-amber-500/10 text-amber-600',
  chief_accountant: 'bg-violet-500/10 text-violet-600',
  accountant: 'bg-violet-500/10 text-violet-600',
  tech_director: 'bg-sky-500/10 text-sky-600',
  engineer: 'bg-emerald-500/10 text-emerald-600',
  head_manager: 'bg-primary/10 text-primary',
  object_manager: 'bg-primary/10 text-primary',
  designer: 'bg-orange-500/10 text-orange-600',
  supply: 'bg-teal-500/10 text-teal-600',
  tender_specialist: 'bg-indigo-500/10 text-indigo-600',
  commissioning_engineer: 'bg-yellow-500/10 text-yellow-600',
  service_engineer: 'bg-cyan-500/10 text-cyan-600',
  installation_team: 'bg-lime-500/10 text-lime-600',
  admin: 'bg-slate-500/10 text-slate-600',
  agent: 'bg-pink-500/10 text-pink-600',
};

const roles = Object.keys(ROLE_LABELS) as UserRole[];

export function RolesSection() {
  return (
    <div>
      <div className="mb-4">
        <h2 className="typo-h2">Роли в системе</h2>
        <p className="typo-descriptor mt-0.5">Описание уровней доступа для каждой роли</p>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">№</TableHead>
            <TableHead>Роль</TableHead>
            <TableHead>Описание доступа</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roles.map((role, idx) => {
            const Icon = roleIcons[role];
            return (
              <TableRow key={role}>
                <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-md ${roleColors[role]}`}>
                      <Icon size={14} />
                    </div>
                    <Badge variant="secondary" className="font-medium">{ROLE_LABELS[role]}</Badge>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
