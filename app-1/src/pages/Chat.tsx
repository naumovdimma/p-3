import { useEffect, useState, useCallback, useRef } from 'react';
import { ChatList } from '@/components/chat/ChatList';
import { ChatThread } from '@/components/chat/ChatThread';
import { ChatInfoPanel } from '@/components/chat/ChatInfoPanel';
import { NewChatDialog } from '@/components/chat/NewChatDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useSearchParams } from '@/lib/router-compat';
import {
  getConversation,
  listConversations,
  refreshConversations,
  refreshMessages,
  setCurrentUserId,
  subscribeChat,
  type Conversation,
} from '@/services/chat-data';

type MobileView = 'list' | 'thread' | 'info';

const CONVERSATIONS_POLL_MS = 10_000;
const MESSAGES_POLL_MS = 4_000;

export default function ChatPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>(() => listConversations());
  const [activeId, setActiveId] = useState<number | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [mobileView, setMobileView] = useState<MobileView>('list');
  const [searchParams] = useSearchParams();
  const requestedConversation = searchParams.get('conversation');
  const [missingConversation, setMissingConversation] = useState(false);
  const activeIdRef = useRef<number | null>(null);

  // Sync current user id once auth resolves
  useEffect(() => {
    if (user?.id) setCurrentUserId(user.id);
  }, [user?.id]);

  // Subscribe to in-memory cache changes
  const refresh = useCallback(() => {
    setConversations(listConversations());
  }, []);

  useEffect(() => {
    return subscribeChat(refresh);
  }, [refresh]);

  // Initial load + polling for conversation list
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const tick = async () => {
      try {
        await refreshConversations();
        if (cancelled) return;
        // Auto-select first conversation if none chosen
        if (activeIdRef.current === null) {
          const requested = requestedConversation
            ? listConversations().find((conversation) => String(conversation.id) === requestedConversation)
            : undefined;
          if (requested) {
            activeIdRef.current = requested.id;
            setActiveId(requested.id);
            setMobileView('thread');
            setMissingConversation(false);
            return;
          }
          if (requestedConversation) setMissingConversation(true);
          const first = listConversations()[0];
          if (first) {
            activeIdRef.current = first.id;
            setActiveId(first.id);
          }
        }
      } catch (e) {
        console.warn('[chat] refreshConversations failed', e);
      }
    };
    tick();
    const t = window.setInterval(tick, CONVERSATIONS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [user?.id, requestedConversation]);

  // Polling for messages of the active conversation
  useEffect(() => {
    activeIdRef.current = activeId;
    if (activeId === null) return;
    let cancelled = false;
    const initial = async () => {
      try {
        await refreshMessages(activeId);
      } catch (e) {
        console.warn('[chat] refreshMessages failed', e);
      }
    };
    const incremental = async () => {
      if (cancelled) return;
      try {
        await refreshMessages(activeId, { incremental: true });
      } catch (e) {
        console.warn('[chat] refreshMessages incremental failed', e);
      }
    };
    initial();
    const t = window.setInterval(incremental, MESSAGES_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [activeId]);

  const active = activeId !== null ? getConversation(activeId) ?? null : null;

  return (
    <div className="relative flex h-[calc(100vh-3.5rem)] min-h-0 overflow-hidden bg-background">
      {missingConversation && (
        <div className="absolute top-2 left-1/2 z-20 -translate-x-1/2 rounded-md border border-border bg-card px-4 py-2 text-sm text-muted-foreground shadow-sm">
          Диалог недоступен или больше не существует.
        </div>
      )}
      {/* List: desktop always; mobile only when view==='list' */}
      <div
        className={
          'h-full min-h-0 w-full md:w-[340px] md:shrink-0 min-w-0 overflow-hidden ' +
          (mobileView === 'list' ? 'flex' : 'hidden md:flex')
        }
      >
        <ChatList
          conversations={conversations}
          activeId={activeId}
          onSelect={(id) => {
            setActiveId(id);
            setInfoOpen(false);
            setMobileView('thread');
          }}
          onNewChat={() => setNewOpen(true)}
        />
      </div>

      {/* Thread: desktop always; mobile only when view==='thread' */}
      <div
        className={
          'flex-1 min-w-0 min-h-0 overflow-hidden ' +
          (mobileView === 'thread' ? 'flex' : 'hidden md:flex')
        }
      >
        <ChatThread
          conversation={active}
          onChanged={refresh}
          onToggleInfo={active ? () => {
            setInfoOpen((v) => !v);
            setMobileView((v) => (v === 'info' ? 'thread' : 'info'));
          } : undefined}
          infoOpen={infoOpen}
          onBack={() => setMobileView('list')}
        />
      </div>

      {/* Info panel: desktop side; mobile fullscreen */}
      {active && infoOpen && (
        <div
          className={
            'fixed inset-0 z-40 h-full min-h-0 overflow-hidden md:static md:z-auto md:w-80 md:shrink-0 ' +
            (mobileView === 'info' ? 'block' : 'hidden md:block')
          }
        >
          <ChatInfoPanel
            conversation={active}
            onClose={() => {
              setInfoOpen(false);
              setMobileView('thread');
            }}
            onChanged={refresh}
          />
        </div>
      )}

      <NewChatDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onCreated={(id) => {
          refresh();
          setActiveId(id);
          setMobileView('thread');
        }}
      />
    </div>
  );
}
