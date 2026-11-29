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
  /** Changes whenever the signed-in account is left. */
  accountEpoch: number;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const [chat, setChat] = useState<{
    epoch: number;
    messages: ChatMessage[];
  }>({ epoch: 0, messages: [] });

  // Drop the conversation when the account signs out or is replaced, including
  // from another tab. This provider lives in the root layout, so it outlives
  // client-side navigation to the login page.
  useEffect(() => {
    let userId: string | null = null;

    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;

      if (userId && userId !== nextUserId) {
        setChat((current) => ({ epoch: current.epoch + 1, messages: [] }));
      }

      userId = nextUserId;
    });

    return () => subscription.unsubscribe();
  }, []);

  const { epoch, messages } = chat;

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
    () => ({ messages, addMessage, accountEpoch: epoch }),
    [messages, addMessage, epoch],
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
