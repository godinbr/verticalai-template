import { createClient } from '@/lib/supabase/server'
import { Star, TrendingUp, Clock, Users } from 'lucide-react'

export default async function AnalyticsPage() {
  const supabase = await createClient()

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

  const [
    { data: surveys },
    { data: services },
    { data: mechanics },
    { data: appointments },
  ] = await Promise.all([
    supabase
      .from('surveys')
      .select('rating, responded_at, wants_callback, google_review_sent')
      .gte('responded_at', thirtyDaysAgo)
      .not('rating', 'is', null),
    supabase
      .from('services')
      .select('progress_percent, work_started_at, work_completed_at, assigned_user_id, status')
      .gte('created_at', thirtyDaysAgo),
    supabase
      .from('entrepreneur_users')
      .select('id, first_name, last_name')
      .eq('role', 'mechanic')
      .eq('is_active', true),
    supabase
      .from('appointments')
      .select('created_via, status, created_at')
      .gte('created_at', thirtyDaysAgo),
  ])

  // Calculs satisfaction
  const avgRating = surveys && surveys.length > 0
    ? (surveys.reduce((sum, s) => sum + Number(s.rating), 0) / surveys.length)
    : 0
  const ratingDist = [5, 4, 3, 2, 1].map((r) => ({
    rating: r,
    count: surveys?.filter((s) => Number(s.rating) === r).length ?? 0,
  }))
  const maxRatingCount = Math.max(...ratingDist.map((r) => r.count), 1)

  // Calculs RDV
  const totalAppts = appointments?.length ?? 0
  const aiAppts = appointments?.filter((a) => a.created_via === 'ai_call').length ?? 0
  const cancelledAppts = appointments?.filter((a) => a.status === 'cancelled').length ?? 0

  // Calculs productivité mécanicien
  const mechanicStats = (mechanics ?? []).map((mech) => {
    const mechServices = (services ?? []).filter((s) => s.assigned_user_id === mech.id)
    const completed = mechServices.filter((s) => s.work_started_at && s.work_completed_at)

    const avgDuration = completed.length > 0
      ? completed.reduce((sum, s) => {
          const start = new Date(s.work_started_at!).getTime()
          const end = new Date(s.work_completed_at!).getTime()
          return sum + (end - start) / 60000
        }, 0) / completed.length
      : 0

    return {
      id: mech.id,
      name: `${mech.first_name} ${mech.last_name}`,
      totalServices: mechServices.length,
      completedServices: completed.length,
      avgDurationMinutes: Math.round(avgDuration),
    }
  })

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Analytiques</h1>
        <p className="text-gray-500 mt-1">30 derniers jours</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <KpiCard
          icon={Star}
          label="Satisfaction moyenne"
          value={avgRating > 0 ? `${avgRating.toFixed(1)} / 5` : 'N/A'}
          sub={`${surveys?.length ?? 0} sondage${(surveys?.length ?? 0) > 1 ? 's' : ''}`}
          color="text-yellow-600"
          bg="bg-yellow-50"
        />
        <KpiCard
          icon={TrendingUp}
          label="RDV pris par IA"
          value={`${totalAppts > 0 ? Math.round((aiAppts / totalAppts) * 100) : 0}%`}
          sub={`${aiAppts} / ${totalAppts} rendez-vous`}
          color="text-blue-600"
          bg="bg-blue-50"
        />
        <KpiCard
          icon={Users}
          label="Taux d'annulation"
          value={`${totalAppts > 0 ? Math.round((cancelledAppts / totalAppts) * 100) : 0}%`}
          sub={`${cancelledAppts} annulation${cancelledAppts > 1 ? 's' : ''}`}
          color="text-red-600"
          bg="bg-red-50"
        />
        <KpiCard
          icon={Clock}
          label="Avis Google demandés"
          value={String(surveys?.filter((s) => s.google_review_sent).length ?? 0)}
          sub="Ce mois-ci"
          color="text-green-600"
          bg="bg-green-50"
        />
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Distribution des notes */}
        <div className="bg-white rounded-xl border p-6">
          <h2 className="font-semibold text-gray-900 mb-5">Distribution des notes</h2>
          {surveys?.length === 0 ? (
            <p className="text-gray-400 text-sm">Aucun sondage ce mois-ci</p>
          ) : (
            <div className="space-y-3">
              {ratingDist.map(({ rating, count }) => (
                <div key={rating} className="flex items-center gap-3">
                  <div className="flex gap-0.5 w-20 shrink-0">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3 h-3 ${s <= rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200 fill-gray-200'}`}
                      />
                    ))}
                  </div>
                  <div className="flex-1 bg-gray-100 rounded-full h-2">
                    <div
                      className="bg-yellow-400 h-2 rounded-full transition-all"
                      style={{ width: `${(count / maxRatingCount) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm text-gray-600 w-6 text-right">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Productivité mécaniciens */}
        <div className="bg-white rounded-xl border p-6">
          <h2 className="font-semibold text-gray-900 mb-5">Productivité des mécaniciens</h2>
          {mechanicStats.length === 0 ? (
            <p className="text-gray-400 text-sm">Aucun mécanicien actif</p>
          ) : (
            <div className="space-y-4">
              {mechanicStats.map((mech) => (
                <div key={mech.id} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">{mech.name}</span>
                    <span className="text-xs text-gray-500">{mech.totalServices} service{mech.totalServices > 1 ? 's' : ''}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-xs text-gray-400">Complétés</div>
                      <div className="font-semibold text-gray-900">{mech.completedServices}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">Durée moy.</div>
                      <div className="font-semibold text-gray-900">
                        {mech.avgDurationMinutes > 0 ? `${mech.avgDurationMinutes} min` : 'N/A'}
                      </div>
                    </div>
                  </div>
                  {mech.totalServices > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-xs text-gray-400 mb-1">
                        <span>Taux de complétion</span>
                        <span>{Math.round((mech.completedServices / mech.totalServices) * 100)}%</span>
                      </div>
                      <div className="bg-gray-100 rounded-full h-1.5">
                        <div
                          className="bg-green-500 h-1.5 rounded-full"
                          style={{ width: `${(mech.completedServices / mech.totalServices) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function KpiCard({
  icon: Icon, label, value, sub, color, bg
}: {
  icon: React.ElementType
  label: string
  value: string
  sub: string
  color: string
  bg: string
}) {
  return (
    <div className="bg-white rounded-xl border p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-gray-500">{label}</span>
        <div className={`${bg} p-2 rounded-lg`}>
          <Icon className={`w-4 h-4 ${color}`} />
        </div>
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-400 mt-1">{sub}</div>
    </div>
  )
}
