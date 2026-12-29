
"use client";

import {
  useState,
  useRef,
  useEffect,
  isValidElement,
} from "react";

import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { supabase } from "@/lib/supabase";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type Feedback = "like" | "dislike";
type Conversation = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

// ==========================================
// MARKDOWN CODE BLOCK
// ==========================================

function MarkdownCodeBlock({
  children,
}: {
  children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  const codeElement = isValidElement<{
    className?: string;
    children?: ReactNode;
  }>(children)
    ? children
    : null;

  const codeText = String(
    codeElement?.props.children ?? ""
  );

  const language =
    codeElement?.props.className
      ?.match(/language-([\w+#.-]+)/)?.[1] ?? "code";

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);

      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="my-5 overflow-hidden rounded-xl border border-white/10 bg-[#0b0f17]">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#171c27] px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          {language}
        </span>

        <button
          type="button"
          onClick={copyCode}
          className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-gray-300 transition hover:bg-white/10"
        >
          {copied ? "✓ Copied!" : "▢ Copy code"}
        </button>
      </div>

      <pre className="overflow-x-auto p-5 text-sm leading-7">
        {children}
      </pre>
    </div>
  );
}

// ==========================================
// SUGGESTIONS
// ==========================================

const suggestions = [
  {
    icon: "💡",
    title: "Learn something new",
    description: "Understand difficult topics in simple terms.",
    prompt: "Explain artificial intelligence in simple terms.",
  },
  {
    icon: "💻",
    title: "Write some code",
    description: "Build, debug and understand programming.",
    prompt: "Teach me Python programming from beginner to advanced.",
  },
  {
    icon: "🔐",
    title: "Explore cybersecurity",
    description: "Learn practical ethical hacking and security.",
    prompt:
      "Teach me cybersecurity from beginner level, starting with networking and ethical hacking fundamentals.",
  },
  {
    icon: "📚",
    title: "Research and analyze",
    description: "Explore ideas and understand information.",
    prompt: "How can AI help with academic research?",
  },
];

// ==========================================
// MAIN APPLICATION
// ==========================================

export default function Home() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [accountName, setAccountName] = useState("MubaAI User");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountAvatar, setAccountAvatar] = useState("");
  const [editingConversationId, setEditingConversationId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [renamingConversation, setRenamingConversation] = useState(false);

  // Response actions
  const [feedback, setFeedback] = useState<
    Record<number, Feedback>
  >({});

  const [copiedResponse, setCopiedResponse] =
    useState<number | null>(null);

  useEffect(() => {
    async function loadAccount() {
      const { data: { user }, error } = await supabase.auth.getUser();

      if (error || !user) return;

      setAccountEmail(user.email ?? "");

      setAccountName(
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split("@")[0] ||
        "MubaAI User"
      );

      setAccountAvatar(
        user.user_metadata?.avatar_url ||
        user.user_metadata?.picture ||
        ""
      );
    }

    loadAccount();
  }, []);

  useEffect(() => {
    async function loadConversations() {
      try {
        const response = await fetch("/api/conversations");

        if (!response.ok) {
          throw new Error("Unable to load conversations.");
        }

        const data = await response.json();

        setConversations(data.conversations || []);
      } catch (error) {
        console.error("Conversation loading error:", error);
      } finally {
        setLoadingConversations(false);
      }
    }

    loadConversations();
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const abortControllerRef =
    useRef<AbortController | null>(null);

  // ==========================================
  // AUTO SCROLL
  // ==========================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  // ==========================================
  // COPY COMPLETE AI RESPONSE
  // ==========================================

  async function copyResponse(
    content: string,
    index: number
  ) {
    try {
      await navigator.clipboard.writeText(content);

      setCopiedResponse(index);

      setTimeout(() => {
        setCopiedResponse((current) =>
          current === index ? null : current
        );
      }, 2000);

    } catch {
      setError(
        "Unable to copy response. Please try again."
      );
    }
  }

  // ==========================================
  // LIKE / DISLIKE RESPONSE
  // ==========================================

  function handleFeedback(
    index: number,
    value: Feedback
  ) {
    setFeedback((previous) => {
      const updated = { ...previous };

      if (updated[index] === value) {
        delete updated[index];
      } else {
        updated[index] = value;
      }

      return updated;
    });
  }

  // ==========================================
  // SEND MESSAGE WITH STREAMING
  // ==========================================

  async function sendMessage(
    text = input,
    conversationHistory: Message[] = messages,
    persistUserMessage = true
  ) {
    const userMessage = text.trim();

    if (!userMessage || loading) return;

    const updatedMessages: Message[] = [
      ...conversationHistory,
      { role: "user", content: userMessage },
      { role: "assistant", content: "" },
    ];

    setMessages(updatedMessages);
    setInput("");
    setLoading(true);
    setError("");
    setFeedback({});
    setCopiedResponse(null);

    try {
      let conversationId = currentConversationId;

      // Create a conversation if this is a new chat
      if (!conversationId) {
        const createResponse = await fetch("/api/conversations", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: userMessage.slice(0, 60),
          }),
        });

        const createData = await createResponse.json();

        if (!createResponse.ok || !createData.conversation) {
          throw new Error(
            createData.error || "Unable to create conversation."
          );
        }

        conversationId = createData.conversation.id;

        setCurrentConversationId(conversationId);

        setConversations((previous) => [
          createData.conversation,
          ...previous,
        ]);
      }

      // Save the user's message
      if (persistUserMessage) {
        const saveResponse = await fetch("/api/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            conversationId,
            role: "user",
            content: userMessage,
          }),
        });

        if (!saveResponse.ok) {
          const saveData = await saveResponse.json();
          throw new Error(
            saveData.error || "Unable to save your message."
          );
        }
      }

      const controller = new AbortController();

      abortControllerRef.current = controller;

      const response = await fetch("/api/chat", {
        signal: controller.signal,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userMessage,
          history: conversationHistory,
        }),
      });


      if (!response.ok) {
        let errorMessage =
          "MubaAI could not process your request.";

        try {
          const data = await response.json();
          errorMessage = data.error || errorMessage;
        } catch {
          // Keep the default error message.
        }

        throw new Error(errorMessage);
      }

      if (!response.body) {
        throw new Error(
          "Streaming is not supported by this response."
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let fullReply = "";
      let streamError = "";

      // UPDATE ASSISTANT MESSAGE

      function updateAssistantMessage(content: string) {
        setMessages((previous) => {
          const updated = [...previous];

          const lastIndex = updated.length - 1;

          if (updated[lastIndex]?.role === "assistant") {
            updated[lastIndex] = {
              role: "assistant",
              content,
            };
          }

          return updated;
        });
      }

      // PROCESS STREAM EVENTS

      function processEvent(event: string) {
        const dataLine = event
          .split("\n")
          .find((line) => line.startsWith("data: "));

        if (!dataLine) return;

        const data = dataLine.slice(6);

        if (data === "[DONE]") return;

        const payload = JSON.parse(data);

        if (payload.error) {
          streamError = payload.error;
          return;
        }

        if (payload.text) {
          fullReply += payload.text;
          updateAssistantMessage(fullReply);
        }
      }

      // READ STREAM

      while (true) {
        const { value, done } = await reader.read();

        buffer += decoder.decode(
          value || new Uint8Array(),
          { stream: !done }
        );

        const events = buffer.split("\n\n");

        buffer = events.pop() || "";

        for (const event of events) {
          if (event.trim()) {
            processEvent(event);
          }
        }

        if (done) break;
      }

      // PROCESS REMAINING DATA

      if (buffer.trim()) {
        processEvent(buffer);
      }

      if (streamError) {
        setError(streamError);
      }

      if (!fullReply && !streamError) {
        throw new Error(
          "MubaAI received an empty response."
        );
      }


// Save the completed AI response
if (fullReply && !streamError && conversationId) {
  const saveResponse = await fetch("/api/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      conversationId,
      role: "assistant",
      content: fullReply,
    }),
  });

  if (!saveResponse.ok) {
    console.error("Unable to save AI response.");
    setError(
      "Your AI response was generated, but could not be saved."
    );
  }
}


    } catch (err) {
      if (
        err instanceof Error &&
        err.name === "AbortError"
      ) {
        return;
      }

      const errorMessage =
        err instanceof Error
          ? err.message
          : "Unable to connect to MubaAI.";

      setError(errorMessage);

    } finally {
      abortControllerRef.current = null;
      setLoading(false);
    }
  }

  // ==========================================
  // STOP GENERATING
  // ==========================================

  function stopGenerating() {
    abortControllerRef.current?.abort();
  }

  // ==========================================
  // REGENERATE RESPONSE
  // ==========================================

  function regenerateResponse() {
    if (loading) return;

    const lastUserIndex = messages
      .map((message) => message.role)
      .lastIndexOf("user");

    if (lastUserIndex === -1) return;

    const lastUserMessage = messages[lastUserIndex];

    const previousHistory = messages.slice(
      0,
      lastUserIndex
    );

    sendMessage(
      lastUserMessage.content,
      previousHistory,
      false
    );
  }

  // ==========================================
  // NEW CHAT
  // ==========================================

 function newChat() {
  if (loading) return;

  setMessages([]);
  setInput("");
  setError("");
  setFeedback({});
  setCopiedResponse(null);

  // Start a fresh conversation
  setCurrentConversationId(null);
}

async function openConversation(conversationId: string) {
  if (loading) return;

  setError("");
  setMessages([]);
  setFeedback({});
  setCopiedResponse(null);
  setCurrentConversationId(conversationId);

  try {
    const response = await fetch(
      `/api/messages?conversationId=${encodeURIComponent(conversationId)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Unable to open conversation."
      );
    }

    const loadedMessages: Message[] = data.messages.map(
      (message: { role: "user" | "assistant"; content: string }) => ({
        role: message.role,
        content: message.content,
      })
    );

    setMessages(loadedMessages);

  } catch (error) {
    console.error("Open conversation error:", error);

    setError(
      error instanceof Error
        ? error.message
        : "Unable to open conversation."
    );
  }
}

function startRenamingConversation(conversation: Conversation) {
  if (loading || renamingConversation) return;

  setEditingConversationId(conversation.id);
  setEditingTitle(conversation.title);
  setError("");
}

function cancelRenamingConversation() {
  setEditingConversationId(null);
  setEditingTitle("");
}

async function saveRenamedConversation(conversationId: string) {
  const title = editingTitle.trim();

  if (!title) {
    setError("Conversation title cannot be empty.");
    return;
  }

  if (title.length > 100) {
    setError("Conversation title cannot exceed 100 characters.");
    return;
  }

  setRenamingConversation(true);
  setError("");

  try {
    const response = await fetch("/api/conversations", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: conversationId,
        title,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.conversation) {
      throw new Error(data.error || "Unable to rename conversation.");
    }

    setConversations((previous) =>
      previous
        .map((conversation) =>
          conversation.id === conversationId
            ? data.conversation
            : conversation
        )
        .sort(
          (a, b) =>
            new Date(b.updated_at).getTime() -
            new Date(a.updated_at).getTime()
        )
    );

    cancelRenamingConversation();
  } catch (error) {
    setError(
      error instanceof Error
        ? error.message
        : "Unable to rename conversation."
    );
  } finally {
    setRenamingConversation(false);
  }
}

async function deleteConversation(conversationId: string) {
  if (loading) return;

  const confirmed = window.confirm(
    "Are you sure you want to delete this conversation? This cannot be undone."
  );

  if (!confirmed) return;

  try {
    const response = await fetch("/api/conversations", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id: conversationId }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Unable to delete conversation."
      );
    }

    setConversations((previous) =>
      previous.filter((conversation) => conversation.id !== conversationId)
    );

    if (currentConversationId === conversationId) {
      setCurrentConversationId(null);
      setMessages([]);
      setFeedback({});
      setCopiedResponse(null);
      setError("");
    }

  } catch (error) {
    setError(
      error instanceof Error
        ? error.message
        : "Unable to delete conversation."
    );
  }
}


  async function handleSignOut() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    setError("Unable to sign out. Please try again.");
    return;
  }

  window.location.href = "/login";
}

  // ==========================================
  // USER INTERFACE
  // ==========================================

  return (
    <main className="flex h-dvh min-h-0 overflow-hidden bg-[#090b12] text-white">

      {/* SIDEBAR */}

      <aside className="hidden h-full min-h-0 w-[260px] shrink-0 flex-col overflow-hidden border-r border-white/10 bg-[#0d1019] p-5 md:flex">

        <div className="mb-8 flex shrink-0 items-center gap-3">

          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 text-xl font-bold">
            M
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-wide">
              MubaAI
            </h1>

            <p className="text-[10px] tracking-[2px] text-gray-500">
              INTELLIGENCE WITHOUT LIMITS
            </p>
          </div>

        </div>

        <button
          onClick={newChat}
          disabled={loading}
          className="shrink-0 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-left text-sm transition hover:bg-white/10 disabled:opacity-40"
        >
          <span className="mr-2">＋</span>
          New conversation
        </button>

        <div className="mt-8 shrink-0">

          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-gray-500">
            Workspace
          </p>

          <div className="space-y-4 text-sm text-gray-400">
            <p>◈ Explore AI</p>
            <p>⌘ Coding assistant</p>
            <p>⬡ Cybersecurity</p>
            <p>▤ Research</p>
          </div>

        </div>


<div className="mt-8 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">

  <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-gray-500">
    Recent conversations
  </p>

  {loadingConversations ? (
    <p className="text-sm text-gray-500">
      Loading conversations...
    </p>
  ) : conversations.length > 0 ? (
    <div className="space-y-2">

      {conversations.map((conversation) => (
        <div
          key={conversation.id}
          className={`group flex items-center gap-1 rounded-lg transition hover:bg-white/10 ${
            currentConversationId === conversation.id
              ? "bg-white/10"
              : ""
          }`}
        >
          {editingConversationId === conversation.id ? (
            <div className="flex min-w-0 flex-1 items-center gap-1 px-2 py-1">
              <input
                autoFocus
                value={editingTitle}
                maxLength={100}
                onChange={(event) => setEditingTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    saveRenamedConversation(conversation.id);
                  }

                  if (event.key === "Escape") {
                    cancelRenamingConversation();
                  }
                }}
                disabled={renamingConversation}
                aria-label="Conversation title"
                className="min-w-0 flex-1 rounded-md border border-blue-500/50 bg-[#090b12] px-2 py-1.5 text-sm text-white outline-none focus:border-blue-400 disabled:opacity-50"
              />

              <button
                type="button"
                onClick={() => saveRenamedConversation(conversation.id)}
                disabled={renamingConversation || !editingTitle.trim()}
                title="Save title"
                aria-label="Save title"
                className="rounded-md px-2 py-1.5 text-green-400 transition hover:bg-green-500/10 disabled:opacity-40"
              >
                ✓
              </button>

              <button
                type="button"
                onClick={cancelRenamingConversation}
                disabled={renamingConversation}
                title="Cancel"
                aria-label="Cancel renaming"
                className="rounded-md px-2 py-1.5 text-gray-400 transition hover:bg-white/10 disabled:opacity-40"
              >
                ×
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openConversation(conversation.id)}
                disabled={loading}
                className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm text-gray-400 hover:text-white disabled:opacity-40"
              >
                <span className="mr-2">◷</span>
                {conversation.title}
              </button>

              <button
                type="button"
                onClick={() => startRenamingConversation(conversation)}
                disabled={loading || renamingConversation}
                title="Rename conversation"
                aria-label={`Rename ${conversation.title}`}
                className="rounded-md px-2 py-1 text-gray-500 opacity-0 transition hover:bg-blue-500/20 hover:text-blue-400 group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
              >
                ✎
              </button>

              <button
                type="button"
                onClick={() => deleteConversation(conversation.id)}
                disabled={loading || renamingConversation}
                title="Delete conversation"
                aria-label={`Delete ${conversation.title}`}
                className="mr-2 rounded-md px-2 py-1 text-gray-500 opacity-0 transition hover:bg-red-500/20 hover:text-red-400 group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
              >
                🗑
              </button>
            </>
          )}
        </div>
      ))}

    </div>
  ) : (
    <p className="text-sm text-gray-600">
      Your conversations will appear here.
    </p>
  )}

</div>


        <div className="mt-auto shrink-0 border-t border-white/10 pt-5">

  <div className="flex items-center gap-3 mb-4">

    {accountAvatar ? (
      <img
        src={accountAvatar}
        alt="Profile"
        referrerPolicy="no-referrer"
        className="h-10 w-10 rounded-full object-cover"
      />
    ) : (
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-600 font-bold">
        {accountName.charAt(0).toUpperCase()}
      </div>
    )}

    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium">
        {accountName}
      </p>

      <p className="truncate text-xs text-gray-500">
        {accountEmail}
      </p>
    </div>

  </div>

  <button
    onClick={handleSignOut}
    className="w-full rounded-lg border border-white/10 px-3 py-2 text-left text-sm text-gray-400 transition hover:bg-red-500/10 hover:text-red-400"
  >
    ↪ Sign out
  </button>

</div>


      </aside>

      {/* MAIN WORKSPACE */}

      <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">

        <header className="flex h-[70px] shrink-0 items-center justify-between border-b border-white/10 px-5 md:px-9">

          <div className="flex items-center gap-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 font-bold md:hidden">
              M
            </div>

            <span className="text-sm font-medium text-gray-300">
              MubaAI <span className="text-gray-600">/</span>{" "}
              {messages.length > 0
                ? "Conversation"
                : "New chat"}
            </span>

          </div>

          <button
            onClick={newChat}
            disabled={loading}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs text-gray-300 transition hover:bg-white/10 disabled:opacity-40"
          >
            + New chat
          </button>

        </header>

        {/* CHAT AREA */}

        <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto overscroll-contain px-5 py-8 md:py-12">

          {messages.length === 0 ? (

            <div className="my-auto w-full max-w-[820px]">

              <div className="mb-10 text-center">

                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 text-3xl font-bold shadow-lg shadow-blue-500/20">
                  M
                </div>

                <p className="mb-3 text-xs font-semibold uppercase tracking-[4px] text-blue-400">
                  Intelligence without limits
                </p>

                <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">
                  What can I help you

                  <span className="block bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">
                    with today?
                  </span>
                </h2>

                <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-gray-400 sm:text-base">
                  Welcome to MubaAI. Explore ideas, learn new
                  skills, develop software, study cybersecurity
                  and discover what's possible with artificial intelligence.
                </p>

              </div>

              {/* SUGGESTION CARDS */}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                {suggestions.map((item) => (

                  <button
                    key={item.title}
                    onClick={() => sendMessage(item.prompt)}
                    disabled={loading}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-left transition hover:border-blue-500/50 hover:bg-white/[0.06] disabled:opacity-40"
                  >

                    <span className="text-2xl">
                      {item.icon}
                    </span>

                    <h3 className="mt-4 text-sm font-semibold">
                      {item.title}
                    </h3>

                    <p className="mt-2 text-xs leading-5 text-gray-500">
                      {item.description}
                    </p>

                  </button>

                ))}

              </div>

            </div>

          ) : (

            <div className="w-full max-w-[820px] space-y-7">

              {messages.map((message, index) => (

                <div
                  key={index}
                  className={`flex gap-3 ${
                    message.role === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >

                  {/* MUBA AI AVATAR */}

                  {message.role === "assistant" && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 font-bold">
                      M
                    </div>
                  )}

                  {/* MESSAGE AND ACTIONS */}

                  <div
                    className={`flex min-w-0 flex-col ${
                      message.role === "assistant"
                        ? "w-full max-w-[85%]"
                        : "max-w-[85%]"
                    }`}
                  >

                    {/* MESSAGE BUBBLE */}

                    <div
                      className={`whitespace-pre-wrap break-words rounded-2xl p-4 text-sm leading-7 ${
                        message.role === "user"
                          ? "bg-blue-600 text-white"
                          : "border border-white/10 bg-white/[0.04] text-gray-300"
                      }`}
                    >

                      {message.role === "assistant" ? (

                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          rehypePlugins={[rehypeHighlight]}
                          components={{

                            pre: ({ children }) => (
                              <MarkdownCodeBlock>
                                {children}
                              </MarkdownCodeBlock>
                            ),

                            h1: ({ children }) => (
                              <h1 className="mb-4 mt-6 text-2xl font-bold text-white">
                                {children}
                              </h1>
                            ),

                            h2: ({ children }) => (
                              <h2 className="mb-3 mt-5 text-xl font-semibold text-white">
                                {children}
                              </h2>
                            ),

                            h3: ({ children }) => (
                              <h3 className="mb-2 mt-4 text-lg font-semibold text-white">
                                {children}
                              </h3>
                            ),

                            p: ({ children }) => (
                              <p className="mb-4 leading-7">
                                {children}
                              </p>
                            ),

                            strong: ({ children }) => (
                              <strong className="font-bold text-white">
                                {children}
                              </strong>
                            ),

                            ul: ({ children }) => (
                              <ul className="mb-4 ml-6 list-disc space-y-2">
                                {children}
                              </ul>
                            ),

                            ol: ({ children }) => (
                              <ol className="mb-4 ml-6 list-decimal space-y-2">
                                {children}
                              </ol>
                            ),

                            li: ({ children }) => (
                              <li className="pl-1">
                                {children}
                              </li>
                            ),

                            code: ({ children, className }) => (
                              <code
                                className={`${className || ""} rounded bg-black/30 px-1.5 py-1 font-mono text-sm text-blue-300`}
                              >
                                {children}
                              </code>
                            ),

                            blockquote: ({ children }) => (
                              <blockquote className="my-4 border-l-4 border-blue-500 pl-4 text-gray-400">
                                {children}
                              </blockquote>
                            ),

                          }}
                        >
                          {message.content}
                        </ReactMarkdown>

                      ) : (
                        message.content
                      )}

                    </div>


                    {/* RESPONSE ACTIONS */}

                    {message.role === "assistant" &&
                      message.content.trim() !== "" &&
                      !loading &&
                      index === messages.length - 1 && (

                        <div className="mt-3 flex flex-wrap items-center gap-2">

                          {/* COPY RESPONSE */}

                          <button
                            type="button"
                            onClick={() =>
                              copyResponse(
                                message.content,
                                index
                              )
                            }
                            title="Copy complete response"
                            className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-400 transition hover:border-blue-500/50 hover:bg-white/5 hover:text-white"
                          >
                            {copiedResponse === index ? (
                              <>
                                <span className="text-green-400">✓</span>
                                Copied!
                              </>
                            ) : (
                              <>
                                <span>▢</span>
                                Copy response
                              </>
                            )}
                          </button>

                          {/* LIKE */}

                          <button
                            type="button"
                            onClick={() =>
                              handleFeedback(index, "like")
                            }
                            title="This response was helpful"
                            aria-label="Like response"
                            aria-pressed={feedback[index] === "like"}
                            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                              feedback[index] === "like"
                                ? "border-green-500/40 bg-green-500/10 text-green-400"
                                : "border-white/10 text-gray-400 hover:border-green-500/40 hover:bg-white/5 hover:text-green-400"
                            }`}
                          >
                            <span>👍</span>
                            Like
                          </button>

                          {/* DISLIKE */}

                          <button
                            type="button"
                            onClick={() =>
                              handleFeedback(index, "dislike")
                            }
                            title="This response was not helpful"
                            aria-label="Dislike response"
                            aria-pressed={feedback[index] === "dislike"}
                            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                              feedback[index] === "dislike"
                                ? "border-red-500/40 bg-red-500/10 text-red-400"
                                : "border-white/10 text-gray-400 hover:border-red-500/40 hover:bg-white/5 hover:text-red-400"
                            }`}
                          >
                            <span>👎</span>
                            Dislike
                          </button>

                          {/* REGENERATE */}

                          <button
                            type="button"
                            onClick={regenerateResponse}
                            title="Generate another response"
                            className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-400 transition hover:border-blue-500/50 hover:bg-white/5 hover:text-white"
                          >
                            <span className="text-base">↻</span>
                            Regenerate
                          </button>

                        </div>

                      )}

                  </div>

                </div>

              ))}

              {/* LOADING INDICATOR */}

              {loading && (

                <div className="flex items-center gap-3">

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 font-bold">
                    M
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-sm text-gray-400">

                    <span className="animate-pulse">
                      MubaAI is generating...
                    </span>

                    <button
                      type="button"
                      onClick={stopGenerating}
                      className="rounded-lg border border-white/10 px-3 py-1 text-xs text-red-400 transition hover:bg-red-500/10"
                    >
                      Stop
                    </button>

                  </div>

                </div>

              )}

              <div ref={messagesEndRef} />

            </div>

          )}

        </div>

        {/* ERROR MESSAGE */}

        {error && (
          <div className="mx-auto w-full max-w-[900px] shrink-0 px-5 pb-3">
            <p className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
              {error}
            </p>
          </div>
        )}

        {/* MESSAGE COMPOSER */}

        <div className="mx-auto w-full max-w-[900px] shrink-0 px-5 pb-5">

          <form
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
            className="rounded-2xl border border-white/10 bg-[#121722] p-3 shadow-xl"
          >

            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey
                ) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Message MubaAI..."
              rows={2}
              disabled={loading}
              className="w-full resize-none bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-gray-500 disabled:opacity-50"
            />

            <div className="flex items-center justify-between px-1 pt-2">

              <span className="text-[10px] text-gray-500">
                AI assistance · Coding · Research · Cybersecurity
              </span>

              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-medium transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? "Thinking..." : "Send ↑"}
              </button>

            </div>

          </form>

          <p className="mt-3 text-center text-[10px] text-gray-600">
            MubaAI can make mistakes. Verify important information.
          </p>

        </div>

      </section>

    </main>
  );
}
