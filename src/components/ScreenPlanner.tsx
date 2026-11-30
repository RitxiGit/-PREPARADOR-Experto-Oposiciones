import React, { useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Plus } from 'lucide-react';
import type { TopicItem } from '../types';

interface ScreenPlannerProps {
  topics: TopicItem[];
  targetTopics: number;
  completedMilestones: Record<string, boolean>;
  onToggleTopicSelection: (topicId: string) => void;
  onChangeTopicTanda: (topicId: string, tanda: 1 | 2 | 3 | 4) => void;
  onUpdateAulaApplication: (topicId: string, value: string) => void;
  onToggleMilestone: (key: string) => void;
  onOpenTopicWorkspace: (topicId: string) => void;
  onBackToDiagnostic: () => void;
  onGoToDashboard: () => void;
  onAddCustomTopic: (number: string, title: string, block: string, tanda: 1 | 2 | 3 | 4, isNavarra: boolean) => void;
}

export const ScreenPlanner: React.FC<ScreenPlannerProps> = ({
  topics,
  targetTopics,
  completedMilestones,
  onToggleTopicSelection,
  onChangeTopicTanda,
  onUpdateAulaApplication,
  onToggleMilestone,
  onOpenTopicWorkspace,
  onBackToDiagnostic,
  onGoToDashboard,
  onAddCustomTopic,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'synergy' | 'navarra'>('all');
  const [showAllCards, setShowAllCards] = useState(false);
  const [showNewTopicForm, setShowNewTopicForm] = useState(false);
  const [newNum, setNewNum] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newBlock, setNewBlock] = useState('Geografía Física');
  const [newTanda, setNewTanda] = useState<1 | 2 | 3 | 4>(2);
  const [newIsNavarra, setNewIsNavarra] = useState(false);

  const selectedTopics = topics.filter((t) => t.selected);

  const filteredCards = topics.filter((t) => {
    if (filterMode === 'synergy') return t.synergyLabel === 'Sinergia 2x1';
    if (filterMode === 'navarra') return t.isNavarraSpecific;
    return true;
  });

  const displayedCards = showAllCards ? filteredCards : filteredCards.slice(0, 6);

  const tandaStats = ([1, 2, 3, 4] as const).map((tandaNum) => {
    const items = selectedTopics.filter((t) => t.tanda === tandaNum);
    const readyCount = items.filter((t) => t.status === 'ready').length;
    const draftingCount = items.filter((t) => t.status === 'drafting').length;
    const total = Math.max(1, items.length);
    const readyPct = Math.round((readyCount / total) * 100);
    const draftingPct = Math.round((draftingCount / total) * 100);
    return {
      tandaNum,
      count: items.length,
      readyCount,
      draftingCount,
      readyPct,
      draftingPct,
    };
  });

  const handleCreateTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNum.trim() || !newTitle.trim()) return;
    onAddCustomTopic(newNum.trim(), newTitle.trim(), newBlock.trim(), newTanda, newIsNavarra);
    setNewNum('');
    setNewTitle('');
    setShowNewTopicForm(false);
  };

  return (
    <section className="space-y-4">
      <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono font-bold text-slateBlue bg-slateBlueLight px-2 py-0.5 rounded">
              FASE 2
            </span>
            <h1 className="text-lg font-bold text-ink">
              Planificador Estratégico y Sinergias "2x1"
            </h1>
          </div>
          <p className="text-xs text-inkMuted mt-0.5">
            Selección de temas con conexiones directas, vinculación foral y tandas de repaso espaciado.
          </p>
        </div>
        <div className="shrink-0">
          <span
            className={`text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded-full border whitespace-nowrap ${
              selectedTopics.length >= targetTopics
                ? 'bg-salviaLight text-salvia border-salvia/30'
                : 'bg-amberLight text-amberAlert border-amberAlert/30'
            }`}
          >
            {selectedTopics.length} / {targetTopics} temas asignados
          </span>
        </div>
      </div>

      {/* Selector de Temas con Etiquetas de Sinergia "2x1" */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-inkMuted">
              Bloques Temáticos con Potencial Sinergia
            </h2>
            <p className="text-[11px] text-inkMuted mt-0.5">
              Haz clic en la selección o cambia la tanda de estudio para equilibrar tu meta.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'all'
                  ? 'bg-slateBlue text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Todos ({topics.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('synergy')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'synergy'
                  ? 'bg-salvia text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Sinergia 2x1
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('navarra')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filterMode === 'navarra'
                  ? 'bg-slateBlue text-white'
                  : 'bg-paperDark text-inkMuted hover:text-ink'
              }`}
            >
              Clave Navarra
            </button>
            <button
              type="button"
              onClick={() => setShowNewTopicForm((v) => !v)}
              className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-paper border border-slate-300 text-ink hover:bg-slate-100 flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Añadir tema</span>
            </button>
          </div>
        </div>

        {showNewTopicForm && (
          <form
            onSubmit={handleCreateTopic}
            className="p-3 rounded-lg bg-paper border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-inkMuted mb-1">N.º Tema</label>
              <input
                type="text"
                placeholder="Ej: 18"
                value={newNum}
                onChange={(e) => setNewNum(e.target.value)}
                className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2 py-1.5"
                required
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[10px] font-bold text-inkMuted mb-1">Título Oficial</label>
              <input
                type="text"
                placeholder="Título del tema..."
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5"
                required
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold text-inkMuted mb-1">Bloque</label>
              <input
                type="text"
                value={newBlock}
                onChange={(e) => setNewBlock(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5"
              />
            </div>
            <div className="sm:col-span-3 flex items-center gap-2">
              <select
                value={newTanda}
                onChange={(e) => setNewTanda(Number(e.target.value) as 1 | 2 | 3 | 4)}
                className="text-xs font-mono bg-white border border-slate-300 rounded-md px-2 py-1.5"
              >
                <option value={1}>Tanda 1</option>
                <option value={2}>Tanda 2</option>
                <option value={3}>Tanda 3</option>
                <option value={4}>Tanda 4</option>
              </select>
              <label className="flex items-center gap-1 text-[11px] text-ink whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={newIsNavarra}
                  onChange={(e) => setNewIsNavarra(e.target.checked)}
                  className="accent-slateBlue"
                />
                <span>Foral</span>
              </label>
              <button
                type="submit"
                className="px-3 py-1.5 bg-slateBlue text-white rounded-md text-xs font-semibold hover:bg-blue-900 whitespace-nowrap"
              >
                Crear
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {displayedCards.map((topic) => {
            const isSynergy = topic.synergyLabel === 'Sinergia 2x1' && topic.selected;
            return (
              <div
                key={topic.id}
                className={`rounded-lg p-3 transition-colors flex flex-col justify-between ${
                  topic.selected
                    ? isSynergy
                      ? 'border-2 border-salvia bg-salviaLight/10'
                      : 'border border-slateBlue/40 bg-paper'
                    : 'border border-slate-200 bg-white opacity-75 hover:opacity-100'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-1 mb-1">
                    <button
                      type="button"
                      onClick={() => onOpenTopicWorkspace(topic.id)}
                      className="font-mono text-xs font-black text-slateBlue hover:underline"
                    >
                      TEMA {topic.number}
                    </button>
                    {topic.synergyLabel === 'Sinergia 2x1' ? (
                      <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-600 text-white whitespace-nowrap">
                        Sinergia 2x1
                      </span>
                    ) : topic.isNavarraSpecific ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slateBlueLight text-slateBlue whitespace-nowrap">
                        Navarra Específico
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-paperDark text-inkMuted whitespace-nowrap">
                        {topic.block}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-ink leading-snug">{topic.title}</p>
                  <p className="text-[11px] text-inkMuted mt-1 leading-snug">
                    {topic.synergyWith
                      ? `Conecta directamente con ${topic.synergyWith}.`
                      : topic.tribunalTip}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleTopicSelection(topic.id)}
                    className={`font-bold flex items-center gap-1 whitespace-nowrap ${
                      topic.selected ? 'text-salvia' : 'text-inkMuted hover:text-ink'
                    }`}
                  >
                    {topic.selected ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Seleccionado</span>
                      </>
                    ) : (
                      <span>+ Seleccionar</span>
                    )}
                  </button>

                  <select
                    value={topic.tanda}
                    onChange={(e) =>
                      onChangeTopicTanda(topic.id, Number(e.target.value) as 1 | 2 | 3 | 4)
                    }
                    aria-label={`Tanda del tema ${topic.number}`}
                    className="font-mono text-[11px] text-inkMuted bg-transparent border border-slate-200 rounded px-1.5 py-0.5 focus:outline-none focus:border-slateBlue"
                  >
                    <option value={1}>Tanda 1</option>
                    <option value={2}>Tanda 2</option>
                    <option value={3}>Tanda 3</option>
                    <option value={4}>Tanda 4</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {filteredCards.length > 6 && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllCards((v) => !v)}
              className="text-xs font-semibold text-slateBlue hover:underline"
            >
              {showAllCards
                ? 'Mostrar vista compacta (6 bloques)'
                : `Ver los ${filteredCards.length} temas disponibles`}
            </button>
          </div>
        )}
      </div>

      {/* Tabla Mapa Temario - Normativa Navarra */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-inkMuted">
            Matriz de Conexión: Temario ↔ Normativa Foral
          </h3>
          <span className="text-[11px] text-inkMuted">Haz clic en el tema para abrir su editor</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-paper border-b border-slate-200 text-inkMuted font-semibold text-[11px]">
                <th className="py-2 px-2.5">Tema</th>
                <th className="py-2 px-2.5">Bloque / Especialidad</th>
                <th className="py-2 px-2.5">Normativa Foral Aplicable</th>
                <th className="py-2 px-2.5">Aplicación Práctica / Aula Navarra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[11px]">
              {selectedTopics.slice(0, 5).map((topic) => (
                <tr key={topic.id} className="hover:bg-paper/60 transition-colors">
                  <td className="py-2 px-2.5 font-mono font-bold text-slateBlue whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenTopicWorkspace(topic.id)}
                      className="hover:underline"
                    >
                      Tema {topic.number}
                    </button>
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap text-ink">{topic.block}</td>
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] text-ink">
                      {topic.normativaCode}
                    </span>
                  </td>
                  <td className="py-2 px-2.5">
                    <input
                      type="text"
                      value={topic.aulaApplication}
                      onChange={(e) => onUpdateAulaApplication(topic.id, e.target.value)}
                      className="w-full bg-transparent text-[11px] text-inkMuted focus:text-ink border-b border-transparent focus:border-slateBlue focus:outline-none py-0.5"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cronograma Visual por Tandas e Hitos de Repaso */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-inkMuted">
            Cronograma por Tandas y Curva del Olvido
          </h3>
          <span className="text-[11px] font-mono font-semibold text-slateBlue">
            Tanda 1 (Semanas 1-4) · En Curso
          </span>
        </div>

        <div className="space-y-3.5">
          {/* Tanda 1 */}
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1 gap-2 flex-wrap">
              <span className="text-ink">
                Tanda 1: {tandaStats[0].count} Temas Base (Geografía Física y España)
              </span>
              <span className="font-mono text-salvia font-bold tabular-nums">
                {tandaStats[0].readyCount} de {tandaStats[0].count} Listos · Hito de Repaso Activado
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex">
              <div
                className="bg-salvia h-full transition-all duration-300"
                style={{ width: `${tandaStats[0].readyPct}%` }}
                title="Listos"
              />
              <div
                className="bg-emerald-300 h-full transition-all duration-300"
                style={{ width: `${tandaStats[0].draftingPct}%` }}
                title="En Repaso / Redactando"
              />
            </div>
            <div className="flex justify-between text-[10px] text-inkMuted mt-1.5 font-mono flex-wrap gap-2">
              {[
                { key: 't1-R1', label: 'R1: +24h (Superado)' },
                { key: 't1-R2', label: 'R2: +7 días (Superado)' },
                { key: 't1-R3', label: '★ R3: Folio en Blanco (Hoy)' },
                { key: 't1-R4', label: 'R4: +30 días' },
              ].map((m) => {
                const done = Boolean(completedMilestones[m.key]);
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => onToggleMilestone(m.key)}
                    className={`hover:underline ${
                      done
                        ? 'text-salvia font-semibold'
                        : m.key === 't1-R3'
                          ? 'text-slateBlue font-bold'
                          : 'text-inkMuted'
                    }`}
                  >
                    {done ? `✓ ${m.label.replace(' (Superado)', '')}` : m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tanda 2 */}
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1 gap-2 flex-wrap">
              <span className="text-ink">
                Tanda 2: {tandaStats[1].count} Temas Sinergia (Historia Moderna e Instituciones Navarra)
              </span>
              <span className="font-mono text-slateBlue font-bold tabular-nums">
                {tandaStats[1].readyCount} de {tandaStats[1].count} Temas
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex">
              <div
                className="bg-slateBlue h-full transition-all duration-300"
                style={{
                  width: `${Math.max(8, tandaStats[1].readyPct + tandaStats[1].draftingPct)}%`,
                }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-inkMuted mt-1 font-mono">
              <span>Semanas 5 a 8</span>
              <span>
                Inicio simulacro acumulado: {tandaStats[0].count + tandaStats[1].count} temas
              </span>
            </div>
          </div>

          {/* Tandas 3 & 4 */}
          <div className="opacity-80">
            <div className="flex justify-between text-xs font-semibold mb-1 gap-2 flex-wrap">
              <span className="text-ink">
                Tanda 3 & 4: Arte, Historia Contemporánea y Didáctica Foral
              </span>
              <span className="font-mono text-inkMuted tabular-nums">
                {tandaStats[2].count + tandaStats[3].count} Temas Planificados
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden flex">
              <div
                className="bg-slate-400 h-full transition-all duration-300"
                style={{
                  width: `${Math.round(
                    ((tandaStats[2].readyCount +
                      tandaStats[2].draftingCount +
                      tandaStats[3].readyCount) /
                      Math.max(1, tandaStats[2].count + tandaStats[3].count)) *
                      100
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center pt-2.5 border-t border-slate-100 gap-2">
          <button
            type="button"
            onClick={onBackToDiagnostic}
            className="text-xs text-inkMuted hover:text-ink font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a Diagnóstico</span>
          </button>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="px-4 py-2 bg-slateBlue hover:bg-blue-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <span>Ir al Centro de Mando (Dashboard)</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
