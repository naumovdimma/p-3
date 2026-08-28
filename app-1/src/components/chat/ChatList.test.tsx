import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChatList } from './ChatList';
import type { Conversation } from '@/services/chat-data';

const conversations: Conversation[] = [
  {
    id: 1,
    kind: 'group',
    title: 'Проект P-2401 · ТЦ Аврора с очень длинным названием которое должно усекаться',
    subtitle: 'Производство',
    participantIds: [10, 11],
    unread: 12,
    createdAt: new Date().toISOString(),
    lastMessage: {
      id: 1001,
      conversationId: 1,
      authorId: 11,
      text: 'Очень длинное последнее сообщение в списке чатов которое тоже должно усекаться',
      attachments: [],
      createdAt: new Date().toISOString(),
    },
  },
  {
    id: 2,
    kind: 'direct',
    title: 'Анна Иванова',
    subtitle: 'Главный менеджер',
    participantIds: [10, 11],
    unread: 999,
    createdAt: new Date().toISOString(),
  },
];

describe('ChatList — title and unread badge are not visually clipped', () => {
  it('uses safe flex sizing for the list container, rows, title and unread badge', () => {
    const { container } = render(
      <ChatList
        conversations={conversations}
        activeId={null}
        onSelect={() => {}}
        onNewChat={() => {}}
      />,
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toMatch(/\bh-full\b/);
    expect(root.className).toMatch(/\bw-full\b/);
    expect(root.className).toMatch(/\bmin-w-0\b/);
    expect(root.className).toMatch(/\bmin-h-0\b/);

    const scrollArea = root.children[1] as HTMLElement;
    expect(scrollArea.className).toMatch(/\bmin-h-0\b/);
    expect(scrollArea.className).toMatch(/\bflex-1\b/);
    expect(scrollArea.className).toMatch(/\boverflow-y-auto\b/);

    const title = screen.getByText(/ТЦ Аврора с очень длинным/);
    expect(title.className).toMatch(/\btruncate\b/);
    expect(title.className).toMatch(/\bflex-1\b/);

    const badge12 = screen.getByText('12');
    expect(badge12.className).toMatch(/\bshrink-0\b/);
    const badge999 = screen.getByText('999');
    expect(badge999.className).toMatch(/\bshrink-0\b/);

    const rowInner = title.closest('div')?.parentElement as HTMLElement | null;
    expect(rowInner?.className).toMatch(/\bmin-w-0\b/);
  });

  it('does not render a deleted message as the conversation preview', () => {
    const conversation = { ...conversations[0], subtitle: undefined, lastMessage: undefined };
    render(
      <ChatList conversations={[conversation]} activeId={null} onSelect={() => {}} onNewChat={() => {}} />,
    );
    expect(screen.getByText('Нет сообщений')).toBeInTheDocument();
  });
});
