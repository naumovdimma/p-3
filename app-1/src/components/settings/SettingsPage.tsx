import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useRole, ROLE_LABELS } from '@/contexts/RoleContext';
import { useAuth } from '@/contexts/AuthContext';
import { Camera, Eye, EyeOff, Plus, Trash2, Loader2, Pencil } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import type { UserRole } from '@/contexts/RoleContext';
import { getUsers, createUser, updateUser, deleteUser, changePassword, type SystemUser } from '@/services/auth';
import { formatRussianPhone, normalizePhoneForApi } from '@/lib/phone-format';
import { RussianPhoneInput } from '@/components/leads/RussianPhoneInput';
import { toast } from 'sonner';

export function SettingsPage() {
  const { role } = useRole();
  const { user } = useAuth();
  const isAdmin = role === 'director' || role === 'deputy_director';

  const fullName = user?.name || 'Пользователь';

  // Password change
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);

  // Users management
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', username: '', password: '', email: '', role: 'head_manager' as UserRole, phone: '' });
  const [creating, setCreating] = useState(false);

  // Edit user
  const [editOpen, setEditOpen] = useState(false);
  const [editUser, setEditUser] = useState<SystemUser | null>(null);
  const [editForm, setEditForm] = useState({ name: '', username: '', email: '', phone: '', role: '' as string, password: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      setLoadingUsers(true);
      getUsers()
        .then(setUsers)
        .catch(() => toast.error('Ошибка загрузки пользователей'))
        .finally(() => setLoadingUsers(false));
    }
  }, [isAdmin]);

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword) {
      toast.error('Заполните все поля');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Пароли не совпадают');
      return;
    }
    setChangingPwd(true);
    try {
      await changePassword(oldPassword, newPassword);
      toast.success('Пароль изменён');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      toast.error(err instanceof Error && err.message.includes('неверный') ? 'Текущий пароль неверный' : 'Ошибка смены пароля');
    } finally {
      setChangingPwd(false);
    }
  };

  const handleAddUser = async () => {
    if (!newUser.name || !newUser.username || !newUser.password) {
      toast.error('Заполните обязательные поля');
      return;
    }
    const phone = normalizePhoneForApi(newUser.phone);
    if (newUser.phone.trim() && !phone) {
      toast.error('Введите полный номер телефона, например +7 (903) 777-45-17');
      return;
    }
    setCreating(true);
    try {
      const created = await createUser({
        username: newUser.username,
        password: newUser.password,
        email: newUser.email || undefined,
        name: newUser.name,
        role: newUser.role,
        phone,
      });
      setUsers(prev => [...prev, { ...created, phone: created.phone ? formatRussianPhone(created.phone) : null }]);
      setNewUser({ name: '', username: '', password: '', email: '', role: 'head_manager', phone: '' });
      setAddOpen(false);
      toast.success('Пользователь создан');
    } catch (err: unknown) {
      toast.error('Ошибка: ' + (err instanceof Error ? err.message : 'не удалось создать'));
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (u: SystemUser) => {
    setEditUser(u);
    setEditForm({
      name: u.name,
      username: u.username,
      email: u.email || '',
      phone: u.phone ? formatRussianPhone(u.phone) : '',
      role: u.role || 'head_manager',
      password: '',
    });
    setEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editUser) return;
    if (!editForm.name.trim() || !editForm.username.trim()) {
      toast.error('ФИО и логин обязательны');
      return;
    }
    const phone = normalizePhoneForApi(editForm.phone);
    if (editForm.phone.trim() && !phone) {
      toast.error('Введите полный номер телефона, например +7 (903) 777-45-17');
      return;
    }
    setSaving(true);
    try {
      const payload: Parameters<typeof updateUser>[1] = {
        name: editForm.name.trim(),
        username: editForm.username.trim(),
        email: editForm.email.trim(),
        phone,
        role: editForm.role,
      };
      if (editForm.password.trim()) {
        payload.password = editForm.password.trim();
      }
      const updated = await updateUser(editUser.id, payload);
      setUsers(prev => prev.map(u => u.id === editUser.id
        ? { ...u, ...updated, phone: updated.phone ? formatRussianPhone(updated.phone) : null }
        : u));
      setEditOpen(false);
      toast.success('Пользователь обновлён');
    } catch (err: unknown) {
      toast.error('Ошибка: ' + (err instanceof Error ? err.message : 'не удалось сохранить'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (u: SystemUser) => {
    if (u.id === user?.id) {
      toast.error('Нельзя удалить себя');
      return;
    }
    try {
      await deleteUser(u.id);
      setUsers(prev => prev.filter(x => x.id !== u.id));
      toast.success('Пользователь удалён');
    } catch {
      toast.error('Ошибка удаления');
    }
  };

  return (
    <div className="p-6 space-y-6 overflow-y-auto h-full">
      {/* Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Профиль</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4">
            <div className="relative group">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="text-lg bg-primary/10 text-primary">
                  {fullName.split(' ').map(w => w[0]).join('').slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <button className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera size={18} className="text-white" />
              </button>
            </div>
            <div>
              <p className="text-sm font-medium">{fullName}</p>
              <p className="text-xs text-muted-foreground">{user?.username}</p>
              {role && <Badge variant="secondary" className="mt-1">{ROLE_LABELS[role]}</Badge>}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Admin tabs */}
      {isAdmin ? (
        <Tabs defaultValue="password">
          <TabsList>
            <TabsTrigger value="password">Пароль</TabsTrigger>
            <TabsTrigger value="users">Пользователи</TabsTrigger>
          </TabsList>

          <TabsContent value="password">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Смена пароля</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Текущий пароль</Label>
                  <div className="flex items-center gap-2">
                    <Input type={showOld ? 'text' : 'password'} value={oldPassword} onChange={e => setOldPassword(e.target.value)} className="max-w-xs" />
                    <Button variant="ghost" size="icon" onClick={() => setShowOld(!showOld)}>
                      {showOld ? <EyeOff size={16} /> : <Eye size={16} />}
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Новый пароль</Label>
                  <div className="flex items-center gap-2">
                    <Input type={showNew ? 'text' : 'password'} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="max-w-xs" />
                    <Button variant="ghost" size="icon" onClick={() => setShowNew(!showNew)}>
                      {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Подтверждение пароля</Label>
                  <Input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="max-w-xs" />
                </div>
                <Button size="sm" onClick={handleChangePassword} disabled={changingPwd}>
                  {changingPwd && <Loader2 size={14} className="mr-2 animate-spin" />}
                  Сменить пароль
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="users">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Пользователи</CardTitle>
                <Button size="sm" onClick={() => setAddOpen(true)}>
                  <Plus size={15} className="mr-1" /> Добавить
                </Button>
              </CardHeader>
              <CardContent>
                {loadingUsers ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ФИО</TableHead>
                        <TableHead>Логин</TableHead>
                        <TableHead>Роль</TableHead>
                        <TableHead>Телефон</TableHead>
                        <TableHead className="w-20 text-right">Действия</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {users.map(u => (
                        <TableRow key={u.id} className="group">
                          <TableCell className="font-medium">{u.name}</TableCell>
                          <TableCell className="text-muted-foreground">{u.username}</TableCell>
                          <TableCell>
                            <Badge variant="secondary">{ROLE_LABELS[u.role as UserRole] || u.role || '—'}</Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{u.phone ? formatRussianPhone(u.phone) : '—'}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                onClick={() => handleOpenEdit(u)}
                              >
                                <Pencil size={14} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive"
                                onClick={() => handleDeleteUser(u)}
                                disabled={u.id === user?.id}
                              >
                                <Trash2 size={14} />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {users.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                            Нет пользователей
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Смена пароля</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Текущий пароль</Label>
              <Input type={showOld ? 'text' : 'password'} value={oldPassword} onChange={e => setOldPassword(e.target.value)} className="max-w-xs" />
            </div>
            <div className="space-y-1.5">
              <Label>Новый пароль</Label>
              <Input type={showNew ? 'text' : 'password'} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="max-w-xs" />
            </div>
            <div className="space-y-1.5">
              <Label>Подтверждение</Label>
              <Input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="max-w-xs" />
            </div>
            <Button size="sm" onClick={handleChangePassword} disabled={changingPwd}>
              {changingPwd && <Loader2 size={14} className="mr-2 animate-spin" />}
              Сменить пароль
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Add user dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Новый пользователь</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>ФИО *</Label>
              <Input value={newUser.name} onChange={e => setNewUser(p => ({ ...p, name: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Логин (username) *</Label>
              <Input value={newUser.username} onChange={e => setNewUser(p => ({ ...p, username: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={newUser.email} onChange={e => setNewUser(p => ({ ...p, email: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Пароль *</Label>
              <Input value={newUser.password} onChange={e => setNewUser(p => ({ ...p, password: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Телефон</Label>
              <RussianPhoneInput
                value={newUser.phone}
                onValueChange={phone => setNewUser(p => ({ ...p, phone }))}
                placeholder="+7 (___) ___-__-__"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Роль</Label>
              <Select value={newUser.role} onValueChange={v => setNewUser(p => ({ ...p, role: v as UserRole }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLE_LABELS).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Отмена</Button>
            <Button onClick={handleAddUser} disabled={creating}>
              {creating && <Loader2 size={14} className="mr-2 animate-spin" />}
              Добавить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit user dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Редактирование пользователя</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>ФИО *</Label>
              <Input value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Логин (username) *</Label>
              <Input value={editForm.username} onChange={e => setEditForm(p => ({ ...p, username: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={editForm.email} onChange={e => setEditForm(p => ({ ...p, email: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Новый пароль <span className="text-muted-foreground font-normal">(оставьте пустым, если не меняете)</span></Label>
              <Input
                type="text"
                value={editForm.password}
                onChange={e => setEditForm(p => ({ ...p, password: e.target.value }))}
                placeholder="••••••"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Телефон</Label>
              <RussianPhoneInput
                value={editForm.phone}
                onValueChange={phone => setEditForm(p => ({ ...p, phone }))}
                placeholder="+7 (___) ___-__-__"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Роль</Label>
              <Select value={editForm.role} onValueChange={v => setEditForm(p => ({ ...p, role: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLE_LABELS).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Отмена</Button>
            <Button onClick={handleSaveEdit} disabled={saving}>
              {saving && <Loader2 size={14} className="mr-2 animate-spin" />}
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
