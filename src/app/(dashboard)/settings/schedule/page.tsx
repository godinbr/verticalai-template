'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Save, ChevronLeft, ChevronRight, Plus, X, AlertCircle } from 'lucide-react'
import { format, startOfWeek, addDays, addWeeks, subWeeks, isSameDay, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'

const DAYS_OF_WEEK = [
  { value: 1, short: 'Lun' }, { value: 2, short: 'Mar' },
  { value: 3, short: 'Mer' }, { value: 4, short: 'Jeu' },
  { value: 5, short: 'Ven' }, { value: 6, short: 'Sam' },
  { value: 0, short: 'Dim' },
]

interface CapacityRule {
  id?: string
  day_of_week: number
  time_from: string
  time_to: string
  max_concurrent: number
  is_closed: boolean
  lunch_from: string | null
  lunch_to: string | null
  lunch_capacity: number
}

interface CapacityException {
  id?: string
  exception_date: string
  time_from: string
  time_to: string
  capacity_override: number
  reason: string
  assigned_user_id?: string
}

interface TeamMember {
  id: string
  first_name: string
  last_name: string
  role: string
}

const DEFAULT_RULES: CapacityRule[] = DAYS_OF_WEEK.map((d) => ({
  day_of_week: d.value,
  time_from: '08:00',
  time_to: '17:00',
  max_concurrent: d.value === 0 ? 0 : 1,
  is_closed: d.value === 0,
  lunch_from: null,
  lunch_to: null,
  lunch_capacity: 0,
}))

export default function SchedulePage() {
  const [tab, setTab] = useState<'horaires' | 'exceptions'>('horaires')
  const [rules, setRules] = useState<CapacityRule[]>(DEFAULT_RULES)
  const [exceptions, setExceptions] = useState<CapacityException[]>([])
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([])
  const [entrepreneurId, setEntrepreneurId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [currentWeek, setCurrentWeek] = useState(new Date())
  const [showAddException, setShowAddException] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [newException, setNewException] = useState<Partial<CapacityException>>({
    time_from: '08:00', time_to: '12:00', capacity_override: 0, reason: '',
  })

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const supabase = createClient()
    const { data: ent } = await supabase.from('entrepreneurs').select('id').single()
    if (!ent) return
    setEntrepreneurId(ent.id)

    const [{ data: rulesData }, { data: exceptionsData }, { data: teamData }] = await Promise.all([
      supabase.from('capacity_rules').select('*').eq('entrepreneur_id', ent.id),
      supabase.from('capacity_exceptions').select('*').eq('entrepreneur_id', ent.id)
        .gte('exception_date', format(new Date(), 'yyyy-MM-dd')),
      supabase.from('entrepreneur_users').select('id, first_name, last_name, role')
        .eq('entrepreneur_id', ent.id).eq('is_active', true),
    ])

    if (rulesData && rulesData.length > 0) {
      const merged = DAYS_OF_WEEK.map((d) => {
        const ex = rulesData.find((r: CapacityRule) => r.day_of_week === d.value)
        return ex ?? DEFAULT_RULES.find((r) => r.day_of_week === d.value)!
      })
      setRules(merged)
    }

    setExceptions(exceptionsData ?? [])
    setTeamMembers(teamData ?? [])
    setLoading(false)
  }

  function updateRule(dayValue: number, field: keyof CapacityRule, value: string | number | boolean | null) {
    setRules((prev) => prev.map((r) => r.day_of_week === dayValue ? { ...r, [field]: value } : r))
  }

  async function saveRules() {
    if (!entrepreneurId) return
    setSaving(true)
    const supabase = createClient()
    const rows = rules.map((r) => ({
      ...r, entrepreneur_id: entrepreneurId,
      max_concurrent: r.is_closed ? 0 : r.max_concurrent,
    }))
    await supabase.from('capacity_rules').upsert(rows, { onConflict: 'entrepreneur_id,day_of_week' })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  async function saveException() {
    if (!entrepreneurId || !selectedDate || newException.capacity_override === undefined) return
    const supabase = createClient()
    const row = {
      entrepreneur_id: entrepreneurId,
      exception_date: format(selectedDate, 'yyyy-MM-dd'),
      time_from: newException.time_from!,
      time_to: newException.time_to!,
      capacity_override: newException.capacity_override,
      reason: newException.reason ?? '',
      assigned_user_id: newException.assigned_user_id ?? null,
    }
    await supabase.from('capacity_exceptions').insert(row)
    setShowAddException(false)
    setNewException({ time_from: '08:00', time_to: '12:00', capacity_override: 0, reason: '' })
    await loadData()
  }

  async function deleteException(id: string) {
    const supabase = createClient()
    await supabase.from('capacity_exceptions').delete().eq('id', id)
    setExceptions((prev) => prev.filter((e) => e.id !== id))
  }

  // Semaine courante
  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 })
  const weekDays = DAYS_OF_WEEK.map((d, i) => addDays(weekStart, i))

  function getRuleForDay(date: Date): CapacityRule {
    const dow = date.getDay()
    return rules.find((r) => r.day_of_week === dow) ?? DEFAULT_RULES[0]
  }

  function getExceptionsForDay(date: Date): CapacityException[] {
    const dateStr = format(date, 'yyyy-MM-dd')
    return exceptions.filter((e) => e.exception_date === dateStr)
  }

  function openAddException(date: Date) {
    setSelectedDate(date)
    const rule = getRuleForDay(date)
    setNewException({
      time_from: rule.time_from,
      time_to: rule.time_to,
      capacity_override: Math.max(0, rule.max_concurrent - 1),
      reason: '',
    })
    setShowAddException(true)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Horaires & Capacité</h1>
        <p className="text-gray-500 mt-1">
          Configurez vos heures d'ouverture et gérez les ajustements ponctuels.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit mb-6">
        {(['horaires', 'exceptions'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors capitalize ${
              tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t === 'horaires' ? 'Horaires réguliers' : 'Exceptions & Absences'}
          </button>
        ))}
      </div>

      {/* ===== TAB HORAIRES ===== */}
      {tab === 'horaires' && (
        <>
          <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 mb-6 text-sm text-blue-800">
            Définissez la capacité normale par jour. Pour les ajustements ponctuels (absence, maladie),
            utilisez l'onglet <strong>Exceptions & Absences</strong>.
          </div>

          <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
            <div className="grid grid-cols-[120px_90px_90px_90px_160px_70px] px-4 py-3 bg-gray-50 border-b text-xs font-semibold text-gray-500 uppercase tracking-wider gap-2">
              <div>Jour</div><div>Ouverture</div><div>Fermeture</div>
              <div>RDV max</div><div>Pause repas</div><div>Fermé</div>
            </div>

            {DAYS_OF_WEEK.map((day) => {
              const rule = rules.find((r) => r.day_of_week === day.value)!
              const dayName = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'][day.value]
              const hasLunch = rule.lunch_from && rule.lunch_to
              return (
                <div key={day.value} className={`border-b last:border-b-0 ${rule.is_closed ? 'opacity-50' : ''}`}>
                  <div className="grid grid-cols-[120px_90px_90px_90px_160px_70px] px-4 py-3 items-center gap-2">
                    <div className="font-medium text-gray-900 text-sm">{dayName}</div>
                    <input type="time" value={rule.time_from} disabled={rule.is_closed}
                      onChange={(e) => updateRule(day.value, 'time_from', e.target.value)}
                      className="border border-gray-300 rounded px-2 py-1 text-sm w-full disabled:bg-gray-100" />
                    <input type="time" value={rule.time_to} disabled={rule.is_closed}
                      onChange={(e) => updateRule(day.value, 'time_to', e.target.value)}
                      className="border border-gray-300 rounded px-2 py-1 text-sm w-full disabled:bg-gray-100" />
                    <div className="flex items-center gap-1">
                      <input type="number" min={1} max={20} value={rule.max_concurrent}
                        disabled={rule.is_closed}
                        onChange={(e) => updateRule(day.value, 'max_concurrent', parseInt(e.target.value) || 1)}
                        className="border border-gray-300 rounded px-2 py-1 text-sm w-14 disabled:bg-gray-100" />
                    </div>
                    <div>
                      {!rule.is_closed && (
                          <button
                          onClick={() => {
                            if (hasLunch) {
                              updateRule(day.value, 'lunch_from', null)
                              updateRule(day.value, 'lunch_to', null)
                            } else {
                              updateRule(day.value, 'lunch_from', '12:00')
                              updateRule(day.value, 'lunch_to', '13:00')
                            }
                          }}
                          className={`text-xs px-2 py-1 rounded border transition-colors ${
                            hasLunch
                              ? 'border-orange-300 bg-orange-50 text-orange-700'
                              : 'border-gray-300 text-gray-500 hover:border-gray-400'
                          }`}>
                          {hasLunch ? `${rule.lunch_from?.slice(0,5)} – ${rule.lunch_to?.slice(0,5)}` : '+ Ajouter lunch'}
                        </button>
                      )}
                    </div>
                    <div className="flex justify-center">
                      <input type="checkbox" checked={rule.is_closed}
                        onChange={(e) => updateRule(day.value, 'is_closed', e.target.checked)}
                        className="w-4 h-4 rounded border-gray-300 text-blue-600" />
                    </div>
                  </div>

                  {/* Sous-ligne pause repas */}
                  {hasLunch && !rule.is_closed && (
                    <div className="px-4 pb-3 bg-orange-50/50 border-t border-orange-100">
                      <div className="flex items-center gap-4 flex-wrap">
                        <span className="text-xs text-orange-600 font-medium w-16">↳ Lunch</span>
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-orange-600">De</label>
                          <input type="time" value={rule.lunch_from ?? '12:00'}
                            onChange={(e) => updateRule(day.value, 'lunch_from', e.target.value)}
                            className="border border-orange-200 rounded px-2 py-1.5 text-sm bg-white w-32" />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-orange-600">À</label>
                          <input type="time" value={rule.lunch_to ?? '13:00'}
                            onChange={(e) => updateRule(day.value, 'lunch_to', e.target.value)}
                            className="border border-orange-200 rounded px-2 py-1.5 text-sm bg-white w-32" />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-orange-600">RDV acceptés</label>
                          <input type="number" min={0} max={20} value={rule.lunch_capacity}
                            onChange={(e) => updateRule(day.value, 'lunch_capacity', parseInt(e.target.value) || 0)}
                            className="border border-orange-200 rounded px-2 py-1.5 text-sm bg-white w-16" />
                          <span className="text-xs text-orange-500">
                            {rule.lunch_capacity === 0 ? '(fermé)' : 'simultanés'}
                          </span>
                        </div>
                        <button onClick={() => { updateRule(day.value, 'lunch_from', null); updateRule(day.value, 'lunch_to', null) }}
                          className="text-orange-400 hover:text-red-500 transition-colors ml-auto">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button onClick={saveRules} disabled={saving}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-colors">
              <Save className="w-4 h-4" />
              {saving ? 'Enregistrement...' : 'Enregistrer les horaires'}
            </button>
            {saved && <span className="text-sm text-green-600 font-medium">✓ Sauvegardé</span>}
          </div>
        </>
      )}

      {/* ===== TAB EXCEPTIONS ===== */}
      {tab === 'exceptions' && (
        <>
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 mb-6 text-sm text-amber-800">
            <strong>Exceptions ponctuelles</strong> — absence maladie, remplaçant partiel, fermeture spéciale.
            Ces ajustements s'appliquent uniquement aux dates et plages horaires sélectionnées.
          </div>

          {/* Navigation semaine */}
          <div className="flex items-center justify-between mb-4">
            <button onClick={() => setCurrentWeek(subWeeks(currentWeek, 1))}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="font-semibold text-gray-900 text-sm">
              Semaine du {format(weekStart, 'd MMMM yyyy', { locale: fr })}
            </span>
            <button onClick={() => setCurrentWeek(addWeeks(currentWeek, 1))}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Vue semaine */}
          <div className="grid grid-cols-7 gap-2 mb-6">
            {weekDays.map((date, i) => {
              const rule = getRuleForDay(date)
              const dayExceptions = getExceptionsForDay(date)
              const isToday = isSameDay(date, new Date())
              const isPast = date < new Date() && !isToday

              return (
                <div key={i}
                  className={`bg-white border rounded-xl p-3 min-h-[140px] flex flex-col ${
                    isToday ? 'border-blue-400 ring-1 ring-blue-400' : 'border-gray-200'
                  } ${isPast ? 'opacity-60' : ''}`}>
                  <div className="text-center mb-2">
                    <div className="text-xs text-gray-400 uppercase tracking-wide">
                      {DAYS_OF_WEEK[i].short}
                    </div>
                    <div className={`text-lg font-bold ${isToday ? 'text-blue-600' : 'text-gray-900'}`}>
                      {format(date, 'd')}
                    </div>
                  </div>

                  {rule.is_closed ? (
                    <div className="text-xs text-center text-gray-400 mt-1">Fermé</div>
                  ) : (
                    <div className="text-xs text-center text-gray-500 mb-2">
                      {rule.max_concurrent} RDV max
                    </div>
                  )}

                  {/* Exceptions du jour */}
                  <div className="flex-1 space-y-1">
                    {dayExceptions.map((exc) => (
                      <div key={exc.id}
                        className="bg-amber-50 border border-amber-200 rounded p-1 text-xs group relative">
                        <div className="font-medium text-amber-800">
                          {exc.time_from.slice(0,5)}–{exc.time_to.slice(0,5)}
                        </div>
                        <div className="text-amber-700">
                          {exc.capacity_override === 0 ? 'Fermé' : `${exc.capacity_override} RDV`}
                        </div>
                        {exc.reason && (
                          <div className="text-amber-600 truncate">{exc.reason}</div>
                        )}
                        <button
                          onClick={() => exc.id && deleteException(exc.id)}
                          className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 text-amber-600 hover:text-red-600">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {!isPast && !rule.is_closed && (
                    <button onClick={() => openAddException(date)}
                      className="mt-2 w-full text-xs text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded py-1 transition-colors flex items-center justify-center gap-1">
                      <Plus className="w-3 h-3" /> Ajouter
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          {/* Liste des exceptions à venir */}
          {exceptions.length > 0 && (
            <div className="bg-white border rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b bg-gray-50">
                <h3 className="font-semibold text-sm text-gray-700">Exceptions à venir</h3>
              </div>
              <div className="divide-y">
                {exceptions.sort((a, b) => a.exception_date.localeCompare(b.exception_date)).map((exc) => (
                  <div key={exc.id} className="flex items-center gap-4 px-4 py-3">
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-900">
                        {format(parseISO(exc.exception_date), 'EEEE d MMMM yyyy', { locale: fr })}
                        {' — '}{exc.time_from.slice(0,5)} à {exc.time_to.slice(0,5)}
                      </div>
                      <div className="text-xs text-gray-500">
                        {exc.capacity_override === 0 ? 'Fermé' : `${exc.capacity_override} RDV simultanés max`}
                        {exc.reason && ` — ${exc.reason}`}
                      </div>
                    </div>
                    <button onClick={() => exc.id && deleteException(exc.id)}
                      className="text-gray-400 hover:text-red-600 transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ===== MODAL AJOUT EXCEPTION ===== */}
      {showAddException && selectedDate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="font-semibold text-gray-900">
                Exception — {format(selectedDate, 'EEEE d MMMM', { locale: fr })}
              </h2>
              <button onClick={() => setShowAddException(false)}
                className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">De</label>
                  <input type="time" value={newException.time_from}
                    onChange={(e) => setNewException((p) => ({ ...p, time_from: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">À</label>
                  <input type="time" value={newException.time_to}
                    onChange={(e) => setNewException((p) => ({ ...p, time_to: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Capacité pour cette plage
                </label>
                <div className="flex items-center gap-3">
                  <input type="number" min={0} max={20}
                    value={newException.capacity_override}
                    onChange={(e) => setNewException((p) => ({ ...p, capacity_override: parseInt(e.target.value) || 0 }))}
                    className="w-24 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                  <span className="text-sm text-gray-500">
                    {newException.capacity_override === 0 ? '(fermé)' : 'RDV simultanés max'}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  0 = aucun RDV accepté pour cette plage
                </p>
              </div>

              {teamMembers.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Membre concerné (optionnel)
                  </label>
                  <select
                    value={newException.assigned_user_id ?? ''}
                    onChange={(e) => setNewException((p) => ({ ...p, assigned_user_id: e.target.value || undefined }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                    <option value="">— Aucun membre spécifique —</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.first_name} {m.last_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Raison (optionnel)
                </label>
                <input type="text"
                  placeholder="ex: Jean malade, Remplaçant après-midi..."
                  value={newException.reason}
                  onChange={(e) => setNewException((p) => ({ ...p, reason: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="flex gap-3 px-6 py-4 border-t justify-end">
              <button onClick={() => setShowAddException(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 font-medium">
                Annuler
              </button>
              <button onClick={saveException}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
                Enregistrer l'exception
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
