import React, { useState, useEffect, useRef } from 'react';
import { Bot, X } from 'lucide-react';
import { api } from '../../services/api';

const formatTime = () =>
  new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase();

const formatDateBanner = () =>
  `Today, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;

const makeTicketId = () => `PAW${Math.random().toString(36).substring(2, 11).toUpperCase()}`;

const DEFAULT_CATEGORIES = [
  {
    id: 'cat-orders',
    name: 'Orders & 15-Min Delivery',
    questions: [
      {
        id: 'q1',
        question: 'How fast is PAWS NEAR delivery?',
        answer: 'We deliver pet food, treats, and essentials in 15–20 minutes from your nearest verified pet store! 🐾'
      },
      {
        id: 'q2',
        question: 'How do I track my order?',
        answer: 'Go to Account → Orders & History to see live rider status and map tracking.'
      }
    ]
  },
  {
    id: 'cat-diet',
    name: 'Puppy Diet & Health',
    questions: [
      {
        id: 'q3',
        question: 'How much food should I feed my puppy?',
        answer: 'Puppies (2–6 months) generally need 3–4 small meals a day based on their weight.'
      },
      {
        id: 'q4',
        question: 'Is chocolate bad for cats & dogs?',
        answer: 'Yes! Chocolate is toxic to both dogs and cats. Keep all chocolates away from pets.'
      }
    ]
  }
];

function buildInitialMessages(cats) {
  const now = Date.now();
  const t = formatTime();
  return [
    {
      id: `welcome-${now}`,
      sender: 'bot',
      text: "Hello! Welcome to PAWS NEAR Support.\nI'm PawBot, here to assist you.",
      time: t
    },
    {
      id: `cats-${now + 1}`,
      sender: 'bot',
      text: 'Can you specify what you need help with from the options below?',
      time: t,
      options: cats.map((cat) => ({
        id: `cat-${cat.id}`,
        label: cat.name,
        action: 'select_category',
        category: cat
      })),
      active: true
    }
  ];
}

export default function ChatBotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [ticketId, setTicketId] = useState(makeTicketId);
  const [faqCategories, setFaqCategories] = useState(DEFAULT_CATEGORIES);
  const [messages, setMessages] = useState(() => buildInitialMessages(DEFAULT_CATEGORIES));
  const [isTyping, setIsTyping] = useState(false);
  const [ended, setEnded] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const onOpenPawBot = () => setIsOpen(true);
    window.addEventListener('open-pawbot', onOpenPawBot);
    return () => window.removeEventListener('open-pawbot', onOpenPawBot);
  }, []);

  useEffect(() => {
    fetch(`${api.getBaseUrl()}/chat/faqs?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.categories) && data.categories.length > 0) {
          setFaqCategories(data.categories);
          setMessages((prev) => {
            if (prev.length === 2 && prev[1].active) {
              return buildInitialMessages(data.categories);
            }
            return prev;
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping, ended, isOpen]);

  const pushUserThenBot = (userLabel, buildBotMsg) => {
    const now = Date.now();
    const t = formatTime();

    setMessages((prev) => [
      ...prev.map((m) => (m.active ? { ...m, active: false } : m)),
      { id: `${now}-u`, sender: 'user', text: userLabel, time: t }
    ]);

    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      const botMsg = buildBotMsg(Date.now(), formatTime());
      if (botMsg) {
        setMessages((prev) => [...prev, botMsg]);
      }
    }, 300);
  };

  const buildQuestionsCard = (cat, id, time) => ({
    id: `qs-${id}`,
    sender: 'bot',
    text: `Got it! Can you select the specific question you have regarding ${cat.name}?`,
    time,
    active: true,
    options: [
      ...(cat.questions || []).map((q) => ({
        id: `q-${q.id}`,
        label: q.question,
        action: 'select_question',
        question: q,
        category: cat
      })),
      {
        id: `back-main-${id}`,
        label: '‹ Back to Main Menu',
        action: 'main_menu',
        muted: true
      }
    ]
  });

  const buildCategoriesCard = (id, time) => ({
    id: `cats-${id}`,
    sender: 'bot',
    text: 'Sure! Please choose a category below to continue:',
    time,
    active: true,
    options: faqCategories.map((cat) => ({
      id: `cat-${cat.id}-${id}`,
      label: cat.name,
      action: 'select_category',
      category: cat
    }))
  });

  const triggerEndChat = (label = '👋 End Chat') => {
    if (ended) return;
    const now = Date.now();
    setMessages((prev) => [
      ...prev.map((m) => (m.active ? { ...m, active: false } : m)),
      { id: `${now}-u`, sender: 'user', text: label, time: formatTime() }
    ]);
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      setEnded(true);
    }, 280);
  };

  const handleStartNewChat = () => {
    setTicketId(makeTicketId());
    setEnded(false);
    setIsTyping(false);
    setMessages(buildInitialMessages(faqCategories));
  };

  const handleOptionClick = (opt) => {
    if (isTyping || ended) return;

    if (opt.action === 'select_category') {
      pushUserThenBot(opt.label, (id, time) => buildQuestionsCard(opt.category, id, time));
      return;
    }

    if (opt.action === 'select_question') {
      const { question, category } = opt;
      pushUserThenBot(question.question, (id, time) => ({
        id: `ans-${id}`,
        sender: 'bot',
        text: question.answer,
        time,
        active: true,
        options: [
          { id: `helped-${id}`, label: '✅ Yes, that helped!', action: 'yes_helped' },
          {
            id: `topic-${id}`,
            label: '❓ Ask another question in this topic',
            action: 'another_in_topic',
            category
          },
          { id: `menu-${id}`, label: '🏠 Return to Main Menu', action: 'main_menu' }
        ]
      }));
      return;
    }

    if (opt.action === 'yes_helped') {
      pushUserThenBot('✅ Yes, that helped!', (id, time) => ({
        id: `glad-${id}`,
        sender: 'bot',
        text: 'Awesome! Glad I could help. Have a pawsome day with your furry friend! 🐾✨',
        time,
        active: true,
        options: [
          { id: `another-${id}`, label: '↩️ Ask another question', action: 'main_menu' },
          { id: `end-${id}`, label: '👋 End Chat', action: 'end_chat' }
        ]
      }));
      return;
    }

    if (opt.action === 'another_in_topic') {
      pushUserThenBot('❓ Ask another question in this topic', (id, time) =>
        buildQuestionsCard(opt.category, id, time)
      );
      return;
    }

    if (opt.action === 'main_menu') {
      pushUserThenBot(opt.label, (id, time) => buildCategoriesCard(id, time));
      return;
    }

    if (opt.action === 'end_chat') {
      triggerEndChat('👋 End Chat');
    }
  };

  return (
    <>
      {/* Floating PawBot Toggle Button */}
      <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="relative group bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white p-3.5 sm:p-4 rounded-full shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 flex items-center justify-center border-2 border-white"
          title="PawBot Support"
        >
          {isOpen ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6 animate-pulse-subtle" />}
          {!isOpen && (
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white" />
            </span>
          )}
        </button>
      </div>

      {/* App-Exact PawBot Support Chat Modal */}
      {isOpen && (
        <div className="fixed bottom-20 md:bottom-24 right-3 sm:right-6 z-50 w-[94vw] sm:w-[390px] bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col h-[540px] max-h-[82vh]">
          {/* Header matching App ChatBotScreen */}
          <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-heading font-black text-sm text-slate-900">PawBot Support</span>
                <span className={`w-2 h-2 rounded-full ${ended ? 'bg-slate-400' : 'bg-emerald-500'}`} />
              </div>
              <p className="text-[11px] font-bold text-slate-400 tracking-wide">{ticketId}</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={ended ? handleStartNewChat : () => triggerEndChat('👋 End Chat')}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-black text-[11px]"
              >
                {ended ? 'Start New' : 'End Chat'}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Chat Stream */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#F8FAFC] text-xs">
            <div className="text-center pb-1">
              <span className="inline-block px-3 py-1 rounded-full bg-slate-200/70 text-[10px] font-bold text-slate-600">
                {formatDateBanner()}
              </span>
            </div>

            {messages.map((item) =>
              item.sender === 'user' ? (
                <div key={item.id} className="flex justify-end">
                  <div className="max-w-[82%] bg-[#023047] text-white px-3.5 py-2.5 rounded-2xl rounded-tr-xs shadow-2xs space-y-0.5">
                    <p className="font-semibold leading-relaxed whitespace-pre-line">{item.text}</p>
                    {!!item.time && <p className="text-[9px] text-slate-300 text-right">{item.time}</p>}
                  </div>
                </div>
              ) : (
                <div key={item.id} className="bg-white border border-slate-200 rounded-2xl rounded-tl-xs p-3.5 shadow-2xs max-w-[92%] space-y-2.5">
                  <div>
                    <p className="text-[10px] font-black text-amber-700 uppercase tracking-wider mb-1">PawBot Support</p>
                    <p className="text-slate-800 leading-relaxed whitespace-pre-line font-medium">{item.text}</p>
                    {!!item.time && <p className="text-[9px] text-slate-400 mt-1">{item.time}</p>}
                  </div>

                  {Array.isArray(item.options) && item.options.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {item.options.map((opt) => {
                        const disabled = !item.active || ended || isTyping;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => handleOptionClick(opt)}
                            className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                              disabled
                                ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-default'
                                : opt.muted
                                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                                  : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            )}

            {isTyping && (
              <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-2 w-fit text-[11px] font-bold text-slate-500">
                PawBot is typing...
              </div>
            )}

            {ended && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 text-center space-y-2.5">
                <p className="text-xs font-bold text-slate-600">
                  Chat ended. Need more help? Start a fresh session anytime.
                </p>
                <button
                  type="button"
                  onClick={handleStartNewChat}
                  className="px-4 py-2 rounded-xl bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs"
                >
                  Start New Conversation
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>
      )}
    </>
  );
}
