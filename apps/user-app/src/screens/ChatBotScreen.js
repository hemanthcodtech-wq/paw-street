import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const formatTime = () => {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase();
};

const formatDateBanner = () => {
  const d = new Date();
  return `Today, ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
};

const makeTicketId = () => `PAW${Math.random().toString(36).substring(2, 11).toUpperCase()}`;

const DEFAULT_CATEGORIES = [
  {
    id: 'cat-orders',
    name: 'Orders & 15-Min Delivery',
    questions: [
      { id: 'q1', question: 'How fast is PAWS NEAR delivery?', answer: 'We deliver pet food, treats, and essentials in 15–20 minutes from your nearest verified pet store! 🐾' },
      { id: 'q2', question: 'How do I track my order?', answer: 'Go to Profile → Track Your Order to see live rider status and ETA.' },
    ],
  },
  {
    id: 'cat-diet',
    name: 'Puppy Diet & Health',
    questions: [
      { id: 'q3', question: 'How much food should I feed my puppy?', answer: 'Puppies (2–6 months) generally need 3–4 small meals a day based on their weight.' },
      { id: 'q4', question: 'Is chocolate bad for cats & dogs?', answer: 'Yes! Chocolate is toxic to both dogs and cats. Keep all chocolates away from pets.' },
    ],
  },
];

export default function ChatBotScreen({ navigation }) {
  const { token } = useAuth();
  const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
  const flatListRef = useRef(null);

  const [ticketId, setTicketId] = useState(makeTicketId);
  const [faqCategories, setFaqCategories] = useState(DEFAULT_CATEGORIES);
  const [isTyping, setIsTyping] = useState(false);
  const [ended, setEnded] = useState(false);

  const buildInitialMessages = (cats) => {
    const now = Date.now();
    const t = formatTime();
    return [
      {
        id: `welcome-${now}`,
        sender: 'bot',
        text: "Hello! Welcome to PAWS NEAR Support.\nI'm PawBot, here to assist you.",
        time: t,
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
          category: cat,
        })),
        active: true,
      },
    ];
  };

  const [messages, setMessages] = useState(() => buildInitialMessages(DEFAULT_CATEGORIES));

  useEffect(() => {
    fetch(`${baseUrl}/chat/faqs`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.categories) && data.categories.length > 0) {
          setFaqCategories(data.categories);
          setMessages((prev) => {
            // Only replace initial category options if user hasn't started chatting yet
            if (prev.length === 2 && prev[1].active) {
              return buildInitialMessages(data.categories);
            }
            return prev;
          });
        }
      })
      .catch(() => {});
  }, [baseUrl]);

  useEffect(() => {
    const timer = setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 90);
    return () => clearTimeout(timer);
  }, [messages, isTyping, ended]);

  const pushUserThenBot = (userLabel, buildBotMsg) => {
    const now = Date.now();
    const t = formatTime();

    // Disable all previous interactive cards & append user bubble
    setMessages((prev) => [
      ...prev.map((m) => (m.active ? { ...m, active: false } : m)),
      { id: `${now}-u`, sender: 'user', text: userLabel, time: t },
    ]);

    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      const botMsg = buildBotMsg(Date.now(), formatTime());
      if (botMsg) {
        setMessages((prev) => [...prev, botMsg]);
      }
    }, 320);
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
        category: cat,
      })),
      {
        id: `back-main-${id}`,
        label: '‹ Back to Main Menu',
        action: 'main_menu',
        muted: true,
      },
    ],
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
      category: cat,
    })),
  });

  const handleOptionPress = (opt) => {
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
            category,
          },
          { id: `menu-${id}`, label: '🏠 Return to Main Menu', action: 'main_menu' },
        ],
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
          { id: `end-${id}`, label: '👋 End Chat', action: 'end_chat' },
        ],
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

  const triggerEndChat = (label = '👋 End Chat') => {
    if (ended) return;
    const now = Date.now();
    setMessages((prev) => [
      ...prev.map((m) => (m.active ? { ...m, active: false } : m)),
      { id: `${now}-u`, sender: 'user', text: label, time: formatTime() },
    ]);
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      setEnded(true);
    }, 300);
  };

  const handleStartNewChat = async () => {
    setTicketId(makeTicketId());
    setEnded(false);
    setIsTyping(false);
    setMessages(buildInitialMessages(faqCategories));
    if (token) {
      try {
        await fetch(`${baseUrl}/chat/history`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (_) {}
    }
  };

  return (
    <SafeScreen backgroundColor="#FFFFFF" rawTop edges={['bottom']}>
      <View style={styles.container}>
        {/* Header */}
        <HeaderGradient style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={22} color="#18242B" />
          </TouchableOpacity>
          <View style={styles.headerTitleGroup}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.headerTitle}>PawBot Support</Text>
              <View style={[styles.onlineDot, ended && { backgroundColor: '#94A3B8' }]} />
            </View>
            <Text style={styles.ticketText}>{ticketId}</Text>
          </View>
          <TouchableOpacity
            style={styles.headerActionBtn}
            onPress={ended ? handleStartNewChat : () => triggerEndChat('👋 End Chat')}
          >
            <Text style={styles.headerActionText}>{ended ? 'Start New' : 'End Chat'}</Text>
          </TouchableOpacity>
        </HeaderGradient>

        {/* Chat Stream */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesList}
          ListHeaderComponent={
            <View style={styles.dateBanner}>
              <Text style={styles.dateBannerText}>{formatDateBanner()}</Text>
            </View>
          }
          renderItem={({ item }) =>
            item.sender === 'user' ? (
              <View style={styles.userRow}>
                <View style={styles.userBubble}>
                  <Text style={styles.userText}>{item.text}</Text>
                  {!!item.time && <Text style={styles.userTime}>{item.time}</Text>}
                </View>
              </View>
            ) : (
              <View style={styles.botCard}>
                <Text style={styles.botName}>PawBot Support</Text>
                <Text style={[styles.botText, item.options?.length ? { marginBottom: 12 } : null]}>
                  {item.text}
                </Text>

                {Array.isArray(item.options) &&
                  item.options.map((opt) => {
                    const isDisabled = !item.active || ended || isTyping;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[
                          styles.optionRow,
                          isDisabled && styles.optionRowDisabled,
                        ]}
                        disabled={isDisabled}
                        onPress={() => handleOptionPress(opt)}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            opt.muted && styles.optionTextMuted,
                            isDisabled && styles.optionTextDisabled,
                          ]}
                        >
                          {opt.label}
                        </Text>
                        <Ionicons
                          name="chevron-forward"
                          size={17}
                          color={isDisabled ? '#CBD5E1' : '#D97706'}
                        />
                      </TouchableOpacity>
                    );
                  })}

                {!!item.time && <Text style={styles.botTime}>{item.time}</Text>}
              </View>
            )
          }
          ListFooterComponent={
            <>
              {isTyping && (
                <View style={styles.typingCard}>
                  <Text style={styles.botName}>PawBot Support</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color="#D97706" />
                    <Text style={styles.typingText}>PawBot Support is typing...</Text>
                  </View>
                </View>
              )}

              {ended && (
                <View style={styles.endedBox}>
                  <Text style={styles.endedTitle}>
                    Chat session has ended. Thank you for using PAWS NEAR Support!
                  </Text>
                  <TouchableOpacity style={styles.newChatBtn} onPress={handleStartNewChat}>
                    <Text style={styles.newChatBtnText}>Start New Chat</Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          }
        />
      </View>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleGroup: { flex: 1 },
  headerTitle: { fontSize: 16.5, fontWeight: '900', color: '#18242B' },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#16A34A' },
  ticketText: { fontSize: 12, color: '#1F2937', fontWeight: '600', marginTop: 1 },
  headerActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#18242B',
  },
  headerActionText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  messagesList: { padding: 16, paddingBottom: 36 },
  dateBanner: { alignItems: 'center', marginBottom: 14 },
  dateBannerText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  botCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    maxWidth: '92%',
    borderWidth: 1,
    borderColor: '#FDE68A',
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  botName: { fontSize: 13, fontWeight: '800', color: '#D97706', marginBottom: 5 },
  botText: { fontSize: 14, color: '#0F172A', lineHeight: 20 },
  botTime: { fontSize: 11, color: '#94A3B8', textAlign: 'right', marginTop: 4 },
  userRow: { alignItems: 'flex-end', marginBottom: 12 },
  userBubble: {
    backgroundColor: '#F59E0B',
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: '82%',
  },
  userText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', lineHeight: 20 },
  userTime: { fontSize: 10, color: '#FEF3C7', textAlign: 'right', marginTop: 4 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  optionRowDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#F1F5F9',
  },
  optionText: { fontSize: 13.5, fontWeight: '700', color: '#0F172A', flex: 1, paddingRight: 8 },
  optionTextMuted: { color: '#64748B', fontWeight: '600' },
  optionTextDisabled: { color: '#94A3B8' },
  typingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 13,
    marginBottom: 12,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  typingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  endedBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 18,
    alignItems: 'center',
    marginTop: 6,
  },
  endedTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    marginBottom: 12,
  },
  newChatBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 20,
  },
  newChatBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
});
