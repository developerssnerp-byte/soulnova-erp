import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export interface RecentSchool {
  id: string
  official_name: string
  display_name: string | null
  city: string | null
  state: string | null
  subscription_plan: string
  school_status: string
  created_at: string
}

export interface SuperAdminOverview {
  totalSchools: number | null
  activeSchools: number | null
  pendingSchools: number | null
  activeStaff: number | null
  recentSchools: RecentSchool[]
  loading: boolean
  error: string | null
}

/**
 * Reads platform overview data using the signed-in Super Admin session.
 * PostgreSQL RLS remains the authority for access control.
 */
export function useSuperAdminOverview(): SuperAdminOverview {
  const [overview, setOverview] = useState<SuperAdminOverview>({
    totalSchools: null,
    activeSchools: null,
    pendingSchools: null,
    activeStaff: null,
    recentSchools: [],
    loading: true,
    error: null,
  })

  useEffect(() => {
    let cancelled = false

    async function loadOverview() {
      if (!supabase) {
        if (!cancelled) {
          setOverview(current => ({
            ...current,
            loading: false,
            error: 'Supabase is not configured. Add the project URL and publishable key.',
          }))
        }
        return
      }

      const [schools, total, active, pending, staff] = await Promise.all([
        supabase
          .from('schools')
          .select('id, official_name, display_name, city, state, subscription_plan, school_status, created_at')
          .order('created_at', { ascending: false })
          .limit(5),
        supabase.from('schools').select('id', { count: 'exact', head: true }),
        supabase.from('schools').select('id', { count: 'exact', head: true }).eq('school_status', 'Active'),
        supabase.from('schools').select('id', { count: 'exact', head: true }).eq('school_status', 'Pending Verification'),
        supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('account_status', 'active')
          .in('role', ['school_admin', 'principal', 'accountant', 'hr_manager', 'teacher', 'librarian', 'transport_manager']),
      ])

      const failed = [schools, total, active, pending, staff].find(result => result.error)
      if (cancelled) return

      if (failed?.error) {
        setOverview(current => ({
          ...current,
          loading: false,
          error: failed.error.message,
        }))
        return
      }

      setOverview({
        totalSchools: total.count ?? 0,
        activeSchools: active.count ?? 0,
        pendingSchools: pending.count ?? 0,
        activeStaff: staff.count ?? 0,
        recentSchools: (schools.data ?? []) as RecentSchool[],
        loading: false,
        error: null,
      })
    }

    void loadOverview()
    return () => {
      cancelled = true
    }
  }, [])

  return overview
}
