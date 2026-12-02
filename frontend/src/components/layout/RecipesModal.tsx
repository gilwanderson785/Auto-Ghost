// language: TypeScript, file: frontend/src/components/layout/RecipesModal.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import type { ProjectRecipe } from '../../types/editor';
import { API_BASE_URL } from '../../config';
import { X, BookMarked, Plus, Trash2, Check, Sparkles, Loader2 } from 'lucide-react';

const LOCAL_RECIPES_KEY = 'auto_ghost_recipes_v1';
const LEGACY_LOCAL_RECIPES_KEY = 'mass_video_editor_recipes_v1';

const FALLBACK_BUILTINS: ProjectRecipe[] = [
  {
    id: 'builtin-reels-anticopy',
    name: 'Reels 1080p • Anti-Copy Completo',
    description:
      'Sem template 9:16 Full HD, metadados limpos, corte -0.5s/-0.5s, velocidade 1.04x, ruído rosa, pitch +0.3st e anti-fingerprint.',
    builtin: true,
    config: {
      editorMode: 'direct',
      directConfig: {
        resolutionMode: '9:16',
        width: 1080,
        height: 1920,
        backgroundColor: '#000000',
        fillFrame: true,
      },
      exportQuality: '1080p',
      stripMetadata: true,
      globalSettings: { fit: 'cover', speed: 1.04, flipH: false, trimEnabled: true, trimStart: 0.5, trimEnd: 0.5 },
      audio: { pinkNoise: true, pitchShift: 0.3, normalize: true },
      antiFingerprint: { enabled: true, speedJitter: 0.03, brightnessJitter: 3, contrastJitter: 4, saturationJitter: 4, zoomJitter: 0.03, grainStrength: 4, seed: 0 },
      exportNaming: { mode: 'prefix', prefix: 'reels', startNumber: 1, padDigits: 3 },
    },
  },
  {
    id: 'builtin-tiktok-fast-720',
    name: 'TikTok 720p • Rápido + Espelhado',
    description: 'Sem template 720p rápido, espelhamento horizontal (H-Flip), metadados limpos e renomeação sequencial.',
    builtin: true,
    config: {
      editorMode: 'direct',
      directConfig: { resolutionMode: 'original', width: 1080, height: 1920, backgroundColor: '#000000', fillFrame: true },
      exportQuality: '720p',
      stripMetadata: true,
      globalSettings: { fit: 'cover', speed: 1.05, flipH: true, trimEnabled: true, trimStart: 0.4, trimEnd: 0.4 },
      audio: { pinkNoise: true, pitchShift: 0 },
      antiFingerprint: { enabled: true, speedJitter: 0.02, brightnessJitter: 2, contrastJitter: 3, saturationJitter: 3, zoomJitter: 0.02, grainStrength: 3, seed: 0 },
      exportNaming: { mode: 'sequential', prefix: 'video', startNumber: 1, padDigits: 3 },
    },
  },
];

function readLocalRecipes(): ProjectRecipe[] {
  try {
    const raw =
      window.localStorage.getItem(LOCAL_RECIPES_KEY) ||
      window.localStorage.getItem(LEGACY_LOCAL_RECIPES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalRecipes(items: ProjectRecipe[]): void {
  try {
    window.localStorage.setItem(LOCAL_RECIPES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export const RecipesModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isRecipesModalOpen);
  const setOpen = useEditorStore((s) => s.setRecipesModalOpen);
  const buildCurrentRecipeConfig = useEditorStore((s) => s.buildCurrentRecipeConfig);
  const applyRecipeConfig = useEditorStore((s) => s.applyRecipeConfig);

  const [recipes, setRecipes] = useState<ProjectRecipe[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const fetchRecipes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/presets`);
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      setRecipes(Array.isArray(data.presets) ? data.presets : FALLBACK_BUILTINS);
    } catch {
      setRecipes([...readLocalRecipes(), ...FALLBACK_BUILTINS]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      void fetchRecipes();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen, fetchRecipes]);

  if (!isOpen) return null;

  const handleSaveCurrent = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    setStatusNote(null);
    const config = buildCurrentRecipeConfig();
    try {
      const res = await fetch(`${API_BASE_URL}/api/presets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmed,
          description: description.trim() || 'Receita personalizada salva do projeto atual.',
          config,
        }),
      });
      if (!res.ok) throw new Error('offline');
      await fetchRecipes();
      setName('');
      setDescription('');
      setStatusNote(`Receita "${trimmed}" salva no servidor!`);
    } catch {
      const localItem: ProjectRecipe = {
        id: `local-${Date.now()}`,
        name: trimmed,
        description: description.trim() || 'Receita salva localmente no navegador.',
        builtin: false,
        createdAt: Date.now(),
        config,
      };
      const updated = [localItem, ...readLocalRecipes()];
      writeLocalRecipes(updated);
      setRecipes([...updated, ...FALLBACK_BUILTINS]);
      setName('');
      setDescription('');
      setStatusNote(`Receita "${trimmed}" salva localmente.`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (recipe: ProjectRecipe) => {
    if (recipe.builtin) return;
    if (!confirm(`Apagar a receita "${recipe.name}"?`)) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/presets/${encodeURIComponent(recipe.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('offline');
      await fetchRecipes();
    } catch {
      const remaining = readLocalRecipes().filter((r) => r.id !== recipe.id);
      writeLocalRecipes(remaining);
      setRecipes([...remaining, ...FALLBACK_BUILTINS]);
    }
  };

  const handleApply = (recipe: ProjectRecipe) => {
    applyRecipeConfig(recipe.config || {});
    setAppliedId(recipe.id);
    setStatusNote(`Receita "${recipe.name}" aplicada! Seus vídeos carregados foram preservados.`);
    window.setTimeout(() => setAppliedId(null), 1800);
  };

  const customRecipes = recipes.filter((r) => !r.builtin);
  const builtinRecipes = recipes.filter((r) => r.builtin);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-md select-none">
      <div className="bg-surface border border-border w-full max-w-2xl max-h-[88vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-elevated">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <BookMarked className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                Receitas & Presets de Projeto
              </h2>
              <p className="text-xs text-slate-400">
                Aplique todo o seu setup (qualidade, modo, velocidade, filtros, áudio, anti-copy, renomeação) com 1 clique.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-2 hover:bg-surface-hover rounded-xl text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 flex-1 overflow-y-auto">
          {statusNote && (
            <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{statusNote}</span>
            </div>
          )}

          {/* Save current setup as a new recipe */}
          <form onSubmit={handleSaveCurrent} className="rounded-xl border border-border bg-surface-elevated/70 p-3.5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-primary" />
              Salvar configuração atual como Receita
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome (ex.: Reels 1080p Canal Dark)"
                className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-primary focus:outline-none"
              />
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descrição opcional"
                className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-primary focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold disabled:opacity-40"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookMarked className="w-3.5 h-3.5" />}
              <span>Salvar Receita</span>
            </button>
          </form>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando receitas...
            </div>
          ) : (
            <>
              {customRecipes.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Minhas Receitas ({customRecipes.length})
                  </h4>
                  <div className="space-y-2">
                    {customRecipes.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated/80 p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{r.name}</p>
                          {r.description && (
                            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{r.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleApply(r)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                              appliedId === r.id
                                ? 'bg-emerald-600 text-white'
                                : 'bg-primary hover:bg-primary-hover text-white'
                            }`}
                          >
                            {appliedId === r.id ? 'Aplicada!' : 'Aplicar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(r)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                            title="Apagar receita"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Receitas Prontas
                </h4>
                <div className="space-y-2">
                  {builtinRecipes.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated/50 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-100">{r.name}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{r.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApply(r)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-all ${
                          appliedId === r.id
                            ? 'bg-emerald-600 text-white'
                            : 'bg-surface hover:bg-primary text-slate-200 hover:text-white border border-border hover:border-primary'
                        }`}
                      >
                        {appliedId === r.id ? 'Aplicada!' : 'Aplicar'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
