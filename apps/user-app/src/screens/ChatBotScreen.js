import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, FlatList, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const WELCOME_MSG = {
  id: 'welcome-1',
  sender: 'bot',
  text: "Woof! 🐾 I'm PawBot, your AI Pet Care Assistant. Ask me anything about your pet's diet, puppy training, vaccines, or product recommendations!"
};

export default function ChatBotScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
  const [messages, setMessages] = useState([WELCOME_MSG]);
  const [inputText, setInputText] = useState('');
  const [faqCategories, setFaqCategories] = useState([
    {
      id: 'cat-orders',
      name: 'Orders & 15-Min Delivery',
      questions: [
        { id: 'q1', question: 'How fast is PAW NEAR delivery?', answer: 'We deliver pet food, treats, and essentials in 15–20 minutes from your nearest verified pet store! 🐾' },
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
  ]);
  const [selectedFaqCat, setSelectedFaqCat] = useState(null);

  useEffect(() => {
    fetch(`${baseUrl}/chat/faqs`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.categories) && data.categories.length > 0) {
          setFaqCategories(data.categories);
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectFaqQuestion = (q) => {
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `${now}-u`, sender: 'user', text: q.question },
      { id: `${now + 1}-b`, sender: 'bot', text: q.answer },
    ]);
  };

  useEffect(() => {
    if (!token) {
      setMessages([WELCOME_MSG]);
      return;
    }
    let mounted = true;
    fetch(`${baseUrl}/chat/history`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        if (!mounted) return;
        if (data?.success && Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages([WELCOME_MSG, ...data.messages]);
        } else {
          setMessages([WELCOME_MSG]);
        }
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [token]);

  const handleClearChat = () => {
    Alert.alert('Clear Chat', 'Start a fresh conversation with PawBot?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          setMessages([WELCOME_MSG]);
          if (token) {
            try {
              await fetch(`${baseUrl}/chat/history`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` }
              });
            } catch (_) {}
          }
        }
      }
    ]);
  };

  const quickPrompts = [
    'How much food should I feed my puppy?',
    'What to do for dog tick prevention?',
    'Is chocolate bad for cats?',
    'Recommend top cat wet food'
  ];

  const handleSend = async (textToSend) => {
    const query = textToSend || inputText;
    if (!query.trim()) return;

    const userMsg = { id: Date.now().toString(), sender: 'user', text: query };
    setMessages(prev => [...prev, userMsg]);
    setInputText('');

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${baseUrl}/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message: query })
      });
      const data = await res.json();
      const botReply = data?.reply || "I'm here to help with your pet care questions! 🐾";
      setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), sender: 'bot', text: botReply }]);
    } catch (e) {
      setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), sender: 'bot', text: "Unable to connect right now. Please check your internet and try again! 🐾" }]);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.surface}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTitleGroup}>
          <Text style={styles.headerTitle}>PawBot Pet Assistant</Text>
          <View style={styles.onlineBadge}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>Instant AI Support</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.backBtn} onPress={handleClearChat}>
          <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Messages List with Inline Bot Option Card (PlanToPark / Zepto Style) */}
      <FlatList
        data={messages}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.messagesList}
        renderItem={({ item }) => (
          <View style={[styles.bubbleWrapper, item.sender === 'user' ? styles.userWrapper : styles.botWrapper]}>
            {item.sender === 'bot' && (
              <View style={styles.botAvatar}>
                <Ionicons name="paw" size={14} color="#FFF" />
              </View>
            )}
            <View style={[styles.bubble, item.sender === 'user' ? styles.userBubble : styles.botBubble]}>
              <Text style={[styles.msgText, item.sender === 'user' ? styles.userMsgText : styles.botMsgText]}>
                {item.text}
              </Text>
            </View>
          </View>
        )}
        ListFooterComponent={
          <View style={[styles.bubbleWrapper, styles.botWrapper, { marginTop: 6 }]}>
            <View style={styles.botAvatar}>
              <Ionicons name="paw" size={14} color="#FFF" />
            </View>
            <View style={[styles.bubble, styles.botBubble, { flex: 1, maxWidth: '88%', padding: 14 }]}>
              <Text style={{ fontSize: 13, fontWeight: '900', color: '#D97706', marginBottom: 4 }}>
                PawBot Pet Assistant
              </Text>
              <Text style={{ fontSize: 13, color: '#0F172A', marginBottom: 10 }}>
                {!selectedFaqCat
                  ? 'Can you specify what you need help with from the options below?'
                  : `Select a question in ${selectedFaqCat.name}:`}
              </Text>
              {!selectedFaqCat ? (
                faqCategories.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => setSelectedFaqCat(cat)}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: '#FFFBEB',
                      borderWidth: 1,
                      borderColor: '#FDE68A',
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 11,
                      marginBottom: 8,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A', flex: 1 }}>{cat.name}</Text>
                    <Ionicons name="chevron-forward" size={16} color="#D97706" />
                  </TouchableOpacity>
                ))
              ) : (
                <View>
                  <TouchableOpacity
                    onPress={() => setSelectedFaqCat(null)}
                    style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}
                  >
                    <Ionicons name="arrow-back" size={14} color="#D97706" />
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#D97706', marginLeft: 4 }}>
                      All Categories
                    </Text>
                  </TouchableOpacity>
                  {(selectedFaqCat.questions || []).map((q) => (
                    <TouchableOpacity
                      key={q.id}
                      onPress={() => handleSelectFaqQuestion(q)}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: '#FFFBEB',
                        borderWidth: 1,
                        borderColor: '#FDE68A',
                        borderRadius: 12,
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        marginBottom: 8,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A', flex: 1, paddingRight: 8 }}>
                        {q.question}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color="#D97706" />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </View>
        }
      />

      {/* Quick Prompts */}
      <View style={styles.promptsContainer}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={quickPrompts}
          keyExtractor={(item, idx) => idx.toString()}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.promptChip} onPress={() => handleSend(item)}>
              <Text style={styles.promptText}>{item}</Text>
            </TouchableOpacity>
          )}
        />
      </View>

      {/* Pure Zepto-style guided support — no text input bar */}
    </KeyboardAvoidingView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  headerTitleGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  onlineText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
  },
  messagesList: {
    padding: 16,
    gap: 12,
  },
  bubbleWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
  },
  botWrapper: {
    justifyContent: 'flex-start',
  },
  userWrapper: {
    justifyContent: 'flex-end',
  },
  botAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  botBubble: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  userBubble: {
    backgroundColor: colors.primaryDark,
    borderBottomRightRadius: 4,
  },
  msgText: {
    fontSize: 13,
    lineHeight: 18,
  },
  botMsgText: {
    color: colors.textPrimary,
  },
  userMsgText: {
    color: '#FFF',
    fontWeight: '600',
  },
  promptsContainer: {
    display: 'none',
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  promptChip: {
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    marginRight: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  promptText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: 10,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 13,
    color: colors.textPrimary,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

