import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit3, Save, MessageSquareHeart } from 'lucide-react';

export default function AdminPawBotPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [selectedCatId, setSelectedCatId] = useState(null);
  const [newQ, setNewQ] = useState('');
  const [newA, setNewA] = useState('');
  const [editingQ, setEditingQ] = useState(null);

  const token = localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  useEffect(() => {
    fetch('/api/chat/faqs')
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.categories)) {
          setCategories(data.categories);
          if (data.categories[0]) setSelectedCatId(data.categories[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const saveCategories = async (updated) => {
    setSaving(true);
    try {
      const res = await fetch('/api/chat/faqs', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ categories: updated }),
      });
      const data = await res.json();
      if (data?.success) setCategories(data.categories);
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = () => {
    if (!newCatName.trim()) return;
    const cat = { id: `cat-${Date.now()}`, name: newCatName.trim(), questions: [] };
    const updated = [...categories, cat];
    setNewCatName('');
    setSelectedCatId(cat.id);
    saveCategories(updated);
  };

  const handleDeleteCategory = (id) => {
    const updated = categories.filter((c) => c.id !== id);
    if (selectedCatId === id) setSelectedCatId(updated[0]?.id || null);
    saveCategories(updated);
  };

  const handleSaveQuestion = () => {
    if (!selectedCatId || !newQ.trim() || !newA.trim()) return;
    const updated = categories.map((c) => {
      if (c.id !== selectedCatId) return c;
      if (editingQ) {
        return {
          ...c,
          questions: c.questions.map((q) =>
            q.id === editingQ.id ? { ...q, question: newQ.trim(), answer: newA.trim() } : q
          ),
        };
      }
      return {
        ...c,
        questions: [...c.questions, { id: `q-${Date.now()}`, question: newQ.trim(), answer: newA.trim() }],
      };
    });
    setNewQ('');
    setNewA('');
    setEditingQ(null);
    saveCategories(updated);
  };

  const handleDeleteQuestion = (qId) => {
    const updated = categories.map((c) =>
      c.id === selectedCatId ? { ...c, questions: c.questions.filter((q) => q.id !== qId) } : c
    );
    saveCategories(updated);
  };

  const activeCat = categories.find((c) => c.id === selectedCatId);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <MessageSquareHeart className="w-6 h-6 text-amber-500" />
            PawBot Guided FAQs (Zepto Style)
          </h1>
          <p className="text-sm text-slate-500">Manage support categories, questions & instant answers shown in the User App.</p>
        </div>
        {saving && <span className="text-xs font-bold text-amber-600">Saving...</span>}
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading FAQs...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Categories Column */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="font-bold text-slate-800 text-sm">Categories</h2>
            <div className="flex gap-2">
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category name..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
              <button
                onClick={handleAddCategory}
                className="px-3 py-2 bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
            <div className="space-y-2">
              {categories.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedCatId(c.id)}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between ${
                    selectedCatId === c.id ? 'bg-amber-50 border-amber-400' : 'border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="font-bold text-xs text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-500">{c.questions.length} questions</div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCategory(c.id);
                    }}
                    className="text-rose-500 hover:text-rose-700 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Questions Column */}
          <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
            <h2 className="font-bold text-slate-800 text-sm">
              {activeCat ? `Questions in "${activeCat.name}"` : 'Select a category'}
            </h2>
            {activeCat && (
              <>
                <div className="bg-slate-50 p-3 rounded-xl space-y-2 border border-slate-200">
                  <input
                    value={newQ}
                    onChange={(e) => setNewQ(e.target.value)}
                    placeholder="Question (e.g. How fast is delivery?)"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  />
                  <textarea
                    value={newA}
                    onChange={(e) => setNewA(e.target.value)}
                    placeholder="Instant Answer..."
                    rows={2}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleSaveQuestion}
                      className="px-4 py-2 bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                    >
                      <Save className="w-3.5 h-3.5" /> {editingQ ? 'Update Question' : 'Add Question'}
                    </button>
                    {editingQ && (
                      <button
                        onClick={() => {
                          setEditingQ(null);
                          setNewQ('');
                          setNewA('');
                        }}
                        className="px-3 py-2 bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {activeCat.questions.map((q) => (
                    <div key={q.id} className="p-3 rounded-xl border border-slate-200 flex justify-between gap-3">
                      <div className="flex-1">
                        <div className="font-bold text-xs text-slate-900">{q.question}</div>
                        <div className="text-xs text-slate-600 mt-1">{q.answer}</div>
                      </div>
                      <div className="flex items-start gap-1">
                        <button
                          onClick={() => {
                            setEditingQ(q);
                            setNewQ(q.question);
                            setNewA(q.answer);
                          }}
                          className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
