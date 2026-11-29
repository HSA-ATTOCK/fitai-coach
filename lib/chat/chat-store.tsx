"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { createClient } from "@/lib/supabase/client";
import type { ChatMessage } from "@/types/fitness";

interface ChatContextValue {
  messages: ChatMessage[];
  addMessage: (message: ChatMessage) => void;
  clearMessages: () => void;
  /** Changes whenever the signed-in account is left. */
  accountEpoch: number;
}

const MAX_STORED = 50;
const storageKey = (userId: string) => `fitai:chat:${userId}`;

// sessionStorage keeps the chat to this tab and is gone when it closes.
function readStored(userId: string): ChatMessage[] {
  try {
    const value: unknown = JSON.parse(
      sessionStorage.getItem(storageKey(userId)) ?? "[]",
    );
    return Array.isArray(value) ? (value as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

function writeStored(userId: string, messages: ChatMessage[]) {
  try {
    if (messages.length === 0) sessionStorage.removeItem(storageKey(userId));
    else {
      sessionStorage.setItem(
        storageKey(userId),
        JSON.stringify(messages.slice(-MAX_STORED)),
      );
    }
  } catch {
    // Storage is full or blocked; the chat still works until a reload.
  }
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const [chat, setChat] = useState<{
    epoch: number;
    userId: string | null;
    messages: ChatMessage[];
  }>({ epoch: 0, userId: null, messages: [] });

  // Drop the conversation when the account signs out or is replaced, including
  // from another tab. This provider lives in the root layout, so it outlives
  // client-side navigation to the login page.
  useEffect(() => {
    let userId: string | null = null;

    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;

      if (userId !== nextUserId) {
        const left = userId;
        if (left) writeStored(left, []);

        setChat((current) => ({
          epoch: left ? current.epoch + 1 : current.epoch,
          userId: nextUserId,
          messages: nextUserId ? readStored(nextUserId) : [],
        }));
      }

      userId = nextUserId;
    });

    return () => subscription.unsubscribe();
  }, []);

  const { epoch, userId, messages } = chat;

  useEffect(() => {
    if (userId) writeStored(userId, messages);
  }, [userId, messages]);

  const clearMessages = useCallback(
    () => setChat((current) => ({ ...current, messages: [] })),
    [],
  );

  const addMessage = useCallback(
    (message: ChatMessage) => {
      setChat((current) => {
        // Ignore replies that arrive after the account they belong to is gone.
        if (
          current.epoch !== epoch ||
          current.messages.some((item) => item.id === message.id)
        ) {
          return current;
        }

        return { ...current, messages: [...current.messages, message] };
      });
    },
    [epoch],
  );

  const value = useMemo(
    () => ({ messages, addMessage, clearMessages, accountEpoch: epoch }),
    [messages, addMessage, clearMessages, epoch],
  );

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = useContext(ChatContext);

  if (!context) {
    throw new Error("useChat must be used within ChatProvider");
  }

  return context;
}
