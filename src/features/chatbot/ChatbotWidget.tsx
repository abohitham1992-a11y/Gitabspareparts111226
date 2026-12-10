import { useEffect, useRef, useState } from 'react';
import { Bot, MessageCircle, Send, TriangleAlert, X } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { supabase } from '@/lib/supabase';

type ChatEntry = { role: 'user' | 'assistant'; content: string };

const SUGGESTIONS = ['chatSuggestionQuantity', 'chatSuggestionLocation', 'chatSuggestionCritical', 'chatSuggestionLowStock', 'chatSuggestionPurchase'] as const;

export default function ChatbotWidget() {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{ role: 'assistant', content: language === 'ar' ? t('chatWelcomeAr') : t('chatWelcomeEn') }]);
    }
  }, [open, messages.length, language, t]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const nextMessages: ChatEntry[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setSending(true);
    setError(false);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('unauthorized');
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: nextMessages.filter((m) => m.role === 'user' || m.role === 'assistant').slice(-10) }),
      });
      if (!response.ok) throw new Error(`status-${response.status}`);
      const body = await response.json();
      if (typeof body.reply !== 'string' || !body.reply) throw new Error('bad-body');
      setMessages((current) => [...current, { role: 'assistant', content: body.reply }]);
    } catch {
      setError(true);
      setMessages((current) => [...current, { role: 'assistant', content: language === 'ar' ? t('chatFailedAr') : t('chatFailedEn') }]);
    } finally {
      setSending(false);
    }
  };

  return <div className="chatbot-root">
    {open && <div className="chatbot-panel" role="dialog" aria-label={t('chatTitle')}>
      <div className="chatbot-header"><Bot size={18} /><strong>{t('chatTitle')}</strong><button onClick={() => setOpen(false)} aria-label={t('close')}><X size={16} /></button></div>
      <div className="chatbot-messages" ref={listRef}>
        {messages.map((message, index) => <div key={index} className={`chatbot-message ${message.role}`} dir={/[\u0600-\u06FF]/.test(message.content) ? 'rtl' : 'ltr'}>{message.content}</div>)}
        {sending && <div className="chatbot-message assistant"><span className="chatbot-typing" /></div>}
        {error && <div className="chatbot-error"><TriangleAlert size={14} /> {t('chatFailedShort')}</div>}
      </div>
      {messages.length <= 1 && <div className="chatbot-suggestions">{SUGGESTIONS.map((key) => <button key={key} onClick={() => void send(t(key))}>{t(key)}</button>)}</div>}
      <div className="chatbot-input">
        <input value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void send(input); }} placeholder={t('chatPlaceholder')} aria-label={t('chatTitle')} />
        <button onClick={() => void send(input)} disabled={sending || !input.trim()} aria-label={t('chatSend')}><Send size={16} /></button>
      </div>
    </div>}
    <button className="chatbot-toggle" onClick={() => setOpen((current) => !current)} aria-label={t('chatTitle')}>
      {open ? <X size={20} /> : <MessageCircle size={20} />}
    </button>
  </div>;
}
